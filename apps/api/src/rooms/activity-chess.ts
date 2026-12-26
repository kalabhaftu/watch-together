export type ChessGame = {
  type: 'chess'; board: string[]; turn: 0 | 1; castling: string; enPassant: number | null;
  halfMoves: number; positions: string[]; winnerId: string | null; check: boolean; ended: boolean;
};

const initial = 'rnbqkbnrpppppppp................................PPPPPPPPRNBQKBNR'.split('');
const color = (piece: string): 0 | 1 => piece === piece.toUpperCase() ? 0 : 1;
const onBoard = (row: number, col: number) => row >= 0 && row < 8 && col >= 0 && col < 8;
const index = (row: number, col: number) => row * 8 + col;
const opposite = (side: 0 | 1): 0 | 1 => side === 0 ? 1 : 0;

export function createChess(): ChessGame {
  const game: ChessGame = { type: 'chess', board: [...initial], turn: 0, castling: 'KQkq', enPassant: null,
    halfMoves: 0, positions: [], winnerId: null, check: false, ended: false };
  game.positions.push(position(game));
  return game;
}

function position(game: ChessGame) {
  return `${game.board.join('')}:${game.turn}:${game.castling}:${game.enPassant ?? '-'}`;
}

function attacked(board: string[], target: number, by: 0 | 1): boolean {
  const row = Math.floor(target / 8), col = target % 8;
  const pawnRow = row + (by === 0 ? 1 : -1);
  for (const dc of [-1, 1]) {
    if (onBoard(pawnRow, col + dc) && board[index(pawnRow, col + dc)] === (by === 0 ? 'P' : 'p')) return true;
  }
  for (const [dr, dc] of [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]]) {
    if (onBoard(row + dr!, col + dc!) && board[index(row + dr!, col + dc!)] === (by === 0 ? 'N' : 'n')) return true;
  }
  for (const [dr, dc] of [[-1,-1],[-1,0],[-1,1],[0,-1],[0,1],[1,-1],[1,0],[1,1]]) {
    let r = row + dr!, c = col + dc!, distance = 1;
    while (onBoard(r, c)) {
      const piece = board[index(r, c)];
      if (piece !== '.') {
        if (color(piece!) === by) {
          const p = piece!.toLowerCase();
          if (p === 'q' || (distance === 1 && p === 'k') || (dr === 0 || dc === 0 ? p === 'r' : p === 'b')) return true;
        }
        break;
      }
      r += dr!; c += dc!; distance++;
    }
  }
  return false;
}

function inCheck(board: string[], side: 0 | 1): boolean {
  const king = board.indexOf(side === 0 ? 'K' : 'k');
  return king < 0 || attacked(board, king, opposite(side));
}

function pseudo(game: ChessGame, from: number): number[] {
  const { board, turn } = game;
  const piece = board[from];
  if (!piece || piece === '.' || color(piece) !== turn) return [];
  const row = Math.floor(from / 8), col = from % 8, p = piece.toLowerCase();
  const moves: number[] = [];
  const add = (r: number, c: number) => {
    if (!onBoard(r, c)) return false;
    const target = index(r, c), occupant = board[target];
    if (occupant === '.') { moves.push(target); return true; }
    if (color(occupant!) !== turn && occupant!.toLowerCase() !== 'k') moves.push(target);
    return false;
  };
  if (p === 'p') {
    const direction = turn === 0 ? -1 : 1, next = row + direction;
    if (onBoard(next, col) && board[index(next, col)] === '.') {
      moves.push(index(next, col));
      if (row === (turn === 0 ? 6 : 1) && board[index(row + 2 * direction, col)] === '.') moves.push(index(row + 2 * direction, col));
    }
    for (const dc of [-1, 1]) {
      if (!onBoard(next, col + dc)) continue;
      const target = index(next, col + dc), occupant = board[target];
      if ((occupant !== '.' && color(occupant!) !== turn && occupant!.toLowerCase() !== 'k') || target === game.enPassant) moves.push(target);
    }
  } else if (p === 'n') {
    for (const [dr, dc] of [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]]) add(row + dr!, col + dc!);
  } else {
    const directions = p === 'b' ? [[-1,-1],[-1,1],[1,-1],[1,1]] : p === 'r' ? [[-1,0],[0,-1],[0,1],[1,0]] :
      [[-1,-1],[-1,0],[-1,1],[0,-1],[0,1],[1,-1],[1,0],[1,1]];
    for (const [dr, dc] of directions) {
      let r = row + dr!, c = col + dc!;
      while (onBoard(r, c)) {
        if (!add(r, c) || p === 'k') break;
        r += dr!; c += dc!;
      }
    }
    const home = turn === 0 ? 60 : 4, rook = turn === 0 ? 'R' : 'r';
    if (p === 'k' && from === home && !inCheck(board, turn)) {
      const rights = turn === 0 ? ['K','Q'] : ['k','q'];
      if (game.castling.includes(rights[0]!) && board[home + 1] === '.' && board[home + 2] === '.' &&
        board[home + 3] === rook && !attacked(board, home + 1, opposite(turn)) && !attacked(board, home + 2, opposite(turn))) moves.push(home + 2);
      if (game.castling.includes(rights[1]!) && board[home - 1] === '.' && board[home - 2] === '.' && board[home - 3] === '.' &&
        board[home - 4] === rook && !attacked(board, home - 1, opposite(turn)) && !attacked(board, home - 2, opposite(turn))) moves.push(home - 2);
    }
  }
  return moves;
}

function applyBoard(game: ChessGame, from: number, to: number, promotion = 'q'): string[] {
  const board = [...game.board], piece = board[from];
  if (piece!.toLowerCase() === 'p' && to === game.enPassant) board[to + (game.turn === 0 ? 8 : -8)] = '.';
  if (piece!.toLowerCase() === 'k' && Math.abs(to - from) === 2) {
    const rookFrom = to > from ? from + 3 : from - 4, rookTo = to > from ? from + 1 : from - 1;
    board[rookTo] = board[rookFrom]!; board[rookFrom] = '.';
  }
  board[from] = '.';
  board[to] = piece!.toLowerCase() === 'p' && (to < 8 || to >= 56)
    ? (game.turn === 0 ? promotion.toUpperCase() : promotion.toLowerCase()) : piece!;
  return board;
}

function legal(game: ChessGame, from: number, to: number): boolean {
  return pseudo(game, from).includes(to) && !inCheck(applyBoard(game, from, to), game.turn);
}

export function moveChess(game: ChessGame, players: string[], actor: string, from: number, to: number, promotion = 'q'): ChessGame | null {
  if (game.ended || players[game.turn] !== actor || !Number.isInteger(from) || !Number.isInteger(to) ||
    from < 0 || from > 63 || to < 0 || to > 63 || !['q','r','b','n'].includes(promotion) || !legal(game, from, to)) return null;
  const piece = game.board[from], capture = game.board[to] !== '.' || (piece!.toLowerCase() === 'p' && to === game.enPassant);
  let castling = game.castling;
  const remove = (rights: string) => { for (const right of rights) castling = castling.replace(right, ''); };
  if (piece === 'K') remove('KQ');
  if (piece === 'k') remove('kq');
  for (const [square, right] of [[0,'q'],[7,'k'],[56,'Q'],[63,'K']] as const) if (from === square || to === square) remove(right);
  const next: ChessGame = { ...game, board: applyBoard(game, from, to, promotion), castling,
    enPassant: piece!.toLowerCase() === 'p' && Math.abs(to - from) === 16 ? (to + from) / 2 : null,
    halfMoves: piece!.toLowerCase() === 'p' || capture ? 0 : game.halfMoves + 1, turn: opposite(game.turn), positions: [...game.positions] };
  next.check = inCheck(next.board, next.turn);
  const canMove = next.board.some((p, square) => p !== '.' && color(p) === next.turn && pseudo(next, square).some((dest) => legal(next, square, dest)));
  const key = position(next);
  next.positions = [...next.positions.slice(-100), key];
  if (!canMove || next.halfMoves >= 100 || next.positions.filter((value) => value === key).length >= 3) {
    next.ended = true;
    next.winnerId = !canMove && next.check ? players[game.turn] ?? null : null;
  }
  return next;
}
