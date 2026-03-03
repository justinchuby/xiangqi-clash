/**
 * TournamentBracket — SVG bracket visualization.
 *
 * 180×72 nodes, gold active match highlighting,
 * aura-color winner lines, living bracket animation.
 */

import { ARCHETYPES, type ArchetypeId } from "../archetypes";
import type { TournamentState, MatchId } from "../data/tournament-types";
import { BRACKET_NODE_WIDTH, BRACKET_NODE_HEIGHT } from "../data/tournament-types";

interface TournamentBracketProps {
  state: TournamentState;
  compact?: boolean;
}

const W = BRACKET_NODE_WIDTH;  // 180
const H = BRACKET_NODE_HEIGHT; // 72

// Layout positions for 4-slot single elimination bracket
const SEMI1_X = 0;
const SEMI1_Y = 0;
const SEMI2_X = 0;
const SEMI2_Y = H + 60;
const FINAL_X = W + 80;
const FINAL_Y = (SEMI1_Y + SEMI2_Y + H) / 2 - H / 2;

const SVG_WIDTH = FINAL_X + W + 20;
const SVG_HEIGHT = SEMI2_Y + H + 20;

export function TournamentBracket({ state, compact }: TournamentBracketProps) {
  const { matches, currentMatch } = state;
  const scale = compact ? 0.65 : 1;

  const matchNodes: { matchId: MatchId; x: number; y: number; red: ArchetypeId | null; black: ArchetypeId | null; winner: ArchetypeId | null; isActive: boolean }[] = [
    {
      matchId: "semi1",
      x: SEMI1_X, y: SEMI1_Y,
      red: matches.semi1.red,
      black: matches.semi1.black,
      winner: matches.semi1.result?.winner ?? null,
      isActive: currentMatch === "semi1",
    },
    {
      matchId: "semi2",
      x: SEMI2_X, y: SEMI2_Y,
      red: matches.semi2.red,
      black: matches.semi2.black,
      winner: matches.semi2.result?.winner ?? null,
      isActive: currentMatch === "semi2",
    },
    {
      matchId: "final",
      x: FINAL_X, y: FINAL_Y,
      red: matches.final.status !== "pending" ? matches.final.red : (matches.semi1.result?.winner ?? null),
      black: matches.final.status !== "pending" ? matches.final.black : (matches.semi2.result?.winner ?? null),
      winner: matches.final.result?.winner ?? null,
      isActive: currentMatch === "final",
    },
  ];

  return (
    <div data-testid="tournament-bracket" className="overflow-auto">
      <svg
        width={SVG_WIDTH * scale}
        height={SVG_HEIGHT * scale}
        viewBox={`-10 -10 ${SVG_WIDTH + 20} ${SVG_HEIGHT + 20}`}
        className="mx-auto"
        role="img"
        aria-label="Tournament bracket"
      >
        {/* Connector lines */}
        <ConnectorLine
          from={{ x: SEMI1_X + W, y: SEMI1_Y + H / 2 }}
          to={{ x: FINAL_X, y: FINAL_Y + H / 4 }}
          winner={matches.semi1.result?.winner}
        />
        <ConnectorLine
          from={{ x: SEMI2_X + W, y: SEMI2_Y + H / 2 }}
          to={{ x: FINAL_X, y: FINAL_Y + (3 * H) / 4 }}
          winner={matches.semi2.result?.winner}
        />

        {/* Match nodes */}
        {matchNodes.map(node => (
          <MatchNode key={node.matchId} {...node} />
        ))}
      </svg>
    </div>
  );
}

interface MatchNodeProps {
  matchId: MatchId;
  x: number;
  y: number;
  red: ArchetypeId | null;
  black: ArchetypeId | null;
  winner: ArchetypeId | null;
  isActive: boolean;
}

function MatchNode({ matchId, x, y, red, black, winner, isActive }: MatchNodeProps) {
  const redArch = red ? ARCHETYPES[red] : null;
  const blackArch = black ? ARCHETYPES[black] : null;
  const label = matchId === "final" ? "Final" : matchId === "semi1" ? "Semi-Final 1" : "Semi-Final 2";

  return (
    <g
      data-testid={`bracket-node-${matchId}`}
      aria-label={`${label}: ${redArch?.title ?? "TBD"} vs ${blackArch?.title ?? "TBD"}${
        winner ? `. Winner: ${ARCHETYPES[winner].title}` : ""
      }`}
    >
      {/* Active match glow */}
      {isActive && (
        <rect
          x={x - 3} y={y - 3}
          width={W + 6} height={H + 6}
          rx={10} fill="none"
          stroke="#FFD700" strokeWidth={2}
          opacity={0.7}
          data-testid={`bracket-active-${matchId}`}
        >
          <animate attributeName="opacity" values="0.4;0.9;0.4" dur="2s" repeatCount="indefinite" />
        </rect>
      )}

      {/* Node background */}
      <rect
        x={x} y={y}
        width={W} height={H}
        rx={8} fill="var(--bg-secondary)"
        stroke="var(--border-subtle)" strokeWidth={1}
      />

      {/* Match label */}
      <text
        x={x + W / 2} y={y + 12}
        textAnchor="middle" fontSize={9}
        fill="var(--text-tertiary)"
      >
        {label}
      </text>

      {/* Red slot */}
      <PlayerSlot
        x={x + 8} y={y + 20}
        archetype={redArch}
        isWinner={winner === red && winner !== null}
        side="red"
      />

      {/* VS divider */}
      <text
        x={x + W / 2} y={y + 38}
        textAnchor="middle" fontSize={8}
        fill="var(--text-tertiary)"
      >
        vs
      </text>

      {/* Black slot */}
      <PlayerSlot
        x={x + 8} y={y + 46}
        archetype={blackArch}
        isWinner={winner === black && winner !== null}
        side="black"
      />
    </g>
  );
}

function PlayerSlot({ x, y, archetype, isWinner, side }: {
  x: number; y: number;
  archetype: { title: string; seal: string; auraColor: string } | null;
  isWinner: boolean;
  side: "red" | "black";
}) {
  if (!archetype) {
    return (
      <text x={x} y={y + 12} fontSize={10} fill="var(--text-tertiary)" fontStyle="italic">
        TBD
      </text>
    );
  }

  return (
    <g>
      <text
        x={x + 16} y={y + 12}
        fontSize={11}
        fill={isWinner ? archetype.auraColor : "var(--text-primary)"}
        fontWeight={isWinner ? "bold" : "normal"}
        data-testid={`bracket-${side}-slot`}
      >
        {archetype.title}
        {isWinner && " ✓"}
      </text>
    </g>
  );
}

function ConnectorLine({ from, to, winner }: {
  from: { x: number; y: number };
  to: { x: number; y: number };
  winner: ArchetypeId | undefined | null;
}) {
  const midX = (from.x + to.x) / 2;
  const color = winner ? ARCHETYPES[winner].auraColor : "var(--border-subtle)";

  return (
    <path
      d={`M ${from.x} ${from.y} C ${midX} ${from.y}, ${midX} ${to.y}, ${to.x} ${to.y}`}
      fill="none"
      stroke={color}
      strokeWidth={winner ? 2.5 : 1.5}
      strokeDasharray={winner ? undefined : "4 4"}
      data-testid="bracket-connector"
    >
      {winner && (
        <animate attributeName="stroke-dashoffset" from="20" to="0" dur="0.6s" fill="freeze" />
      )}
    </path>
  );
}
