import { useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { SpringSelect } from '@/components/ui/spring-select';
import { ArrowRight, Pin } from '@/components/ui/icons';
import { sendDiagram } from '../canvas/send';
import { readBoards } from '../canvas/storage';
import {
  parseResearchStore,
  researchStorageKey,
  type ResearchBoard,
} from '../interaction-map/research-model';
import type { Poe2ReferenceData } from '../theory-data';
import type { Diagram } from '../canvas/types';
import {
  idsFromCanvasBoard,
  idsFromResearchBoard,
  maxCanvasTransfer,
  maxResearchTransfer,
  referenceBatch,
  resolveConceptPiece,
} from './concept-transfer';
import './library.css';

const maxTransfer = maxResearchTransfer;
type Source = { id: string; name: string; ids: string[] };
function readResearchBoards(): { boards: ResearchBoard[]; warning: string } {
  try {
    const raw = localStorage.getItem(researchStorageKey);
    if (raw === null) return { boards: [], warning: '' };
    const parsed = parseResearchStore(JSON.parse(raw));
    return parsed
      ? { boards: parsed.boards, warning: '' }
      : { boards: [], warning: 'Saved research boards are invalid and were not imported.' };
  } catch {
    return { boards: [], warning: 'Saved research boards are unavailable and were not imported.' };
  }
}

export function BoardTransfer({
  pieces,
  data,
  onPin,
}: {
  pieces: string[];
  data: Poe2ReferenceData;
  onPin: (ids: string[]) => void;
}) {
  const sourceSnapshot = useMemo(() => {
    const rows: Source[] = [{ id: 'current', name: 'Current concept references', ids: pieces }];
    const warnings: string[] = [];
    try {
      const canvas = readBoards();
      rows.push(
        ...canvas.boards.map((board) => ({
          id: `canvas:${board.id}`,
          name: `Canvas · ${board.title}`,
          ids: idsFromCanvasBoard(board),
        })),
      );
      if (canvas.warning) warnings.push(canvas.warning);
    } catch {
      /* Invalid Canvas data remains untouched and is not offered. */
    }
    const research = readResearchBoards();
    rows.push(
      ...research.boards.map((board) => ({
        id: `research:${board.id}`,
        name: `Research · ${board.name}`,
        ids: idsFromResearchBoard(board),
      })),
    );
    if (research.warning) warnings.push(research.warning);
    return { rows, warning: warnings.join(' ') };
  }, [pieces]);
  const sources = sourceSnapshot.rows;
  const [sourceId, setSourceId] = useState('current');
  const [page, setPage] = useState(0);
  const source = sources.find((row) => row.id === sourceId) ?? sources[0]!;
  const batch = useMemo(() => referenceBatch(source.ids, page), [source, page]);
  const sourceIds = [...new Set(source.ids)];
  const pageCount = batch.pages;
  const pageIds = batch.ids;
  const resolved = useMemo(
    () => pageIds.map((id) => resolveConceptPiece(id, data)),
    [pageIds, data],
  );
  const compatible = resolved.filter((row) => row.card);
  const [chosen, setChosen] = useState<string[]>(
    compatible.slice(0, maxTransfer).map((row) => row.id),
  );
  const [status, setStatus] = useState('');
  useEffect(() => {
    setChosen(compatible.slice(0, maxTransfer).map((row) => row.id));
  }, [source.id, page, data]);
  const checked = chosen.filter((id) => compatible.some((row) => row.id === id));
  const overLimit = compatible.length > maxCanvasTransfer;
  function toggle(id: string, on: boolean) {
    setChosen((old) =>
      on
        ? old.length >= maxTransfer
          ? old
          : [...new Set([...old, id])]
        : old.filter((value) => value !== id),
    );
  }
  function stageCanvas() {
    if (checked.length > maxCanvasTransfer) {
      setStatus(
        `Canvas holds up to ${maxCanvasTransfer} cards. Reduce the selection before staging.`,
      );
      return;
    }
    const selected = checked;
    if (!selected.length) {
      setStatus('Select at least one available reference to stage.');
      return;
    }
    const nodes = selected.map((id, index) => {
      const card = compatible.find((row) => row.id === id)!.card!;
      return {
        ...card,
        id: `theory-${index + 1}`,
        x: (index % 4) * 250,
        y: Math.floor(index / 4) * 140,
      };
    });
    const diagram: Diagram = { nodes, edges: [] };
    try {
      sendDiagram(diagram, 'Theorycrafting handoff');
      setStatus(`${nodes.length} references staged in Canvas. Review the board before keeping it.`);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Canvas could not accept this handoff.');
    }
  }
  return (
    <section className="concept-transfer" aria-label="Theorycrafting board transfer">
      <header>
        <div>
          <h3>Board handoff</h3>
          <p>
            Stage in Canvas creates a separate new board with the selected cards and leaves saved
            boards intact. Causal proof and research associations remain outside Canvas.
          </p>
        </div>
      </header>
      <label className="concept-transfer-source">
        Reference source
        <SpringSelect
          aria-label="Reference source board"
          value={source.id}
          onChange={(event) => {
            setSourceId(event.target.value);
            setPage(0);
          }}
        >
          {sources.map((row) => (
            <option key={row.id} value={row.id}>
              {row.name}
            </option>
          ))}
        </SpringSelect>
      </label>
      {pageCount > 1 && (
        <nav className="concept-transfer-pages" aria-label="Reference batches">
          <span>
            Batch {page + 1} of {pageCount} · {sourceIds.length} total references
          </span>
          <Button
            size="sm"
            variant="ghost"
            disabled={page === 0}
            onClick={() => setPage((old) => Math.max(0, old - 1))}
          >
            Previous batch
          </Button>
          <Button
            size="sm"
            variant="ghost"
            disabled={page + 1 >= pageCount}
            onClick={() => setPage((old) => Math.min(pageCount - 1, old + 1))}
          >
            Next batch
          </Button>
        </nav>
      )}
      {sourceSnapshot.warning && (
        <p className="concept-library-warning" role="status">
          {sourceSnapshot.warning}
        </p>
      )}
      {overLimit && (
        <p className="concept-library-warning" role="status">
          Canvas holds {maxCanvasTransfer} cards. Research boards hold {maxResearchTransfer} pins.
          Choose {maxCanvasTransfer} or fewer before staging in Canvas.
        </p>
      )}
      {resolved.length > 0 ? (
        <fieldset>
          <legend>
            Choose references · {checked.length}/{maxTransfer}
          </legend>
          {resolved.map((row) => (
            <label key={row.id} className={row.reason ? 'is-unavailable' : ''}>
              <input
                type="checkbox"
                checked={checked.includes(row.id)}
                disabled={!row.card || (!checked.includes(row.id) && checked.length >= maxTransfer)}
                onChange={(event) => toggle(row.id, event.target.checked)}
              />
              <span>
                <strong>{row.label}</strong>
                <small>
                  {row.id}
                  {row.reason ? ` · ${row.reason}` : ''}
                </small>
              </span>
            </label>
          ))}
        </fieldset>
      ) : (
        <p className="concept-library-empty">No references are available to transfer.</p>
      )}
      <footer>
        <Button
          size="sm"
          variant="outline"
          disabled={!checked.length || checked.length > maxTransfer}
          onClick={() => onPin(checked)}
        >
          <Pin size={14} />
          Stage selected pins
        </Button>
        <Button size="sm" variant="outline" disabled={!checked.length} onClick={stageCanvas}>
          <ArrowRight size={14} />
          Stage in Canvas
        </Button>
      </footer>
      {status && (
        <p className="concept-library-status" role="status">
          {status}
        </p>
      )}
    </section>
  );
}
