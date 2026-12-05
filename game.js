
import { Chess } from "https://cdn.jsdelivr.net/npm/chess.js@1.4.0/+esm";

const $ = id => document.getElementById(id);

let chess = new Chess();
let playerColor = "w";
let selected = null;
let legalTargets = [];
let worker = null;
let engineReady = false;
let thinking = false;
let gameStarted = false;
let history = [];
let aiDepth = 7;

const pieces = {
  wk:"♔", wq:"♕", wr:"♖", wb:"♗", wn:"♘", wp:"♙",
  bk:"♚", bq:"♛", br:"♜", bb:"♝", bn:"♞", bp:"♟"
};

const levels = {
  2:2,
  4:4,
  7:7,
  10:10,
  13:13,
  16:16
};

document.querySelectorAll(".pick").forEach(button => {
  button.addEventListener("click", () => {
    document.querySelectorAll(".pick").forEach(b =>
      b.classList.remove("active")
    );
    button.classList.add("active");
    playerColor = button.dataset.color;
  });
});

function loadEngine() {
  if (worker) return;

  try {
    worker = new Worker("./stockfish-16.0.0-lite-single.js");

    worker.onmessage = event => {
      const message = String(event.data);

      if (message === "uciok") {
        worker.postMessage("isready");
      }

      if (message === "readyok") {
        engineReady = true;
        if (gameStarted && chess.turn() !== playerColor) {
          makeAIMove();
        }
      }

      if (message.startsWith("bestmove")) {
        const move = message.split(/\s+/)[1];

        if (move && move !== "(none)" && thinking) {
          try {
            const result = chess.move({
              from: move.slice(0, 2),
              to: move.slice(2, 4),
              promotion: move[4] || "q"
            });

            if (result) {
              thinking = false;
              history.push(chess.fen());
              selected = null;
              render();
            }
          } catch (error) {
            thinking = false;
            $("status").textContent = "AI move error";
          }
        } else {
          thinking = false;
          render();
        }
      }
    };

    worker.onerror = () => {
      $("status").textContent = "AI engine failed to load";
      thinking = false;
    };

    worker.postMessage("uci");
  } catch (error) {
    $("status").textContent = "Cannot start AI";
  }
}

$("startGame").addEventListener("click", () => {
  aiDepth = levels[$("level").value] || 7;

  chess = new Chess();
  history = [chess.fen()];
  selected = null;
  gameStarted = true;
  thinking = false;

  $("setup").classList.add("hidden");
  $("game").classList.remove("hidden");

  loadEngine();
  render();

  if (playerColor === "b") {
    $("status").textContent = "AI is starting...";
    makeAIMove();
  }
});

function makeAIMove() {
  if (!gameStarted || thinking || chess.isGameOver()) return;
  if (chess.turn() === playerColor) return;

  if (!engineReady) {
    $("status").textContent = "Loading AI engine...";
    loadEngine();
    return;
  }

  thinking = true;
  selected = null;
  render();

  $("status").textContent = "AI is thinking...";

  worker.postMessage("stop");
  worker.postMessage("position fen " + chess.fen());
  worker.postMessage("go depth " + aiDepth);
}

function render() {
  const board = $("board");
  board.innerHTML = "";

  const files = playerColor === "w"
    ? ["a","b","c","d","e","f","g","h"]
    : ["h","g","f","e","d","c","b","a"];

  const ranks = playerColor === "w"
    ? [8,7,6,5,4,3,2,1]
    : [1,2,3,4,5,6,7,8];

  for (const rank of ranks) {
    for (const file of files) {
      const square = file + rank;
      const piece = chess.get(square);
      const button = document.createElement("button");

      const light = (files.indexOf(file) + ranks.indexOf(rank)) % 2 === 0;

      button.className = "square " + (light ? "light" : "dark");

      if (selected === square) button.classList.add("selected");
      if (legalTargets.includes(square)) button.classList.add("target");

      if (piece) {
        button.textContent = pieces[piece.color + piece.type];
      }

      button.disabled = thinking || chess.isGameOver() ||
        chess.turn() !== playerColor;

      button.addEventListener("click", () => handleSquare(square));

      board.appendChild(button);
    }
  }

  updateStatus();
  updateHistory();
}

function handleSquare(square) {
  if (thinking || chess.turn() !== playerColor || chess.isGameOver()) return;

  const piece = chess.get(square);

  if (selected && legalTargets.includes(square)) {
    const move = {
      from: selected,
      to: square,
      promotion: "q"
    };

    if (piece && piece.color === playerColor) {
      selected = square;
      legalTargets = chess.moves({
        square,
        verbose: true
      }).map(m => m.to);
      render();
      return;
    }

    const movingPiece = chess.get(selected);

    if (movingPiece?.type === "p" &&
        (square[1] === "8" || square[1] === "1")) {
      const choice = prompt("Promosi: q=Queen, r=Rook, b=Bishop, n=Knight", "q");
      const promotion = ["q","r","b","n"].includes(
        (choice || "q").toLowerCase()
      ) ? choice.toLowerCase() : "q";

      move.promotion = promotion;
    }

    try {
      const result = chess.move(move);

      if (result) {
        history.push(chess.fen());
        selected = null;
        legalTargets = [];
        render();
        if (!chess.isGameOver()) makeAIMove();
      }
    } catch (error) {
      selected = null;
      legalTargets = [];
      render();
    }

    return;
  }

  if (piece && piece.color === playerColor) {
    selected = square;
    legalTargets = chess.moves({
      square,
      verbose: true
    }).map(m => m.to);
  } else {
    selected = null;
    legalTargets = [];
  }

  render();
}

function updateStatus() {
  const status = $("status");

  if (chess.isCheckmate()) {
    status.textContent = chess.turn() === playerColor
      ? "Checkmate! You lose."
      : "Checkmate! You win!";
  } else if (chess.isDraw()) {
    status.textContent = "Draw!";
  } else if (thinking) {
    status.textContent = "AI is thinking...";
  } else if (chess.isCheck()) {
    status.textContent = chess.turn() === playerColor
      ? "Your king is in check!"
      : "AI is in check!";
  } else {
    status.textContent = chess.turn() === playerColor
      ? "Your turn"
      : "AI turn";
  }
}

function updateHistory() {
  const list = chess.history();

  $("moves").textContent = list.length
    ? list.map((move, i) =>
        (i % 2 === 0 ? Math.floor(i / 2) + 1 + ". " : "") + move
      ).join(" ")
    : "No moves yet";
}

$("undo").addEventListener("click", () => {
  if (thinking || chess.history().length === 0) return;

  chess.undo();

  if (chess.turn() !== playerColor && chess.history().length > 0) {
    chess.undo();
  }

  selected = null;
  legalTargets = [];
  history.push(chess.fen());
  render();
});

$("restart").addEventListener("click", () => {
  if (thinking && worker) worker.postMessage("stop");

  thinking = false;
  chess = new Chess();
  history = [chess.fen()];
  selected = null;
  legalTargets = [];
  render();

  if (playerColor === "b") makeAIMove();
});

$("newGame").addEventListener("click", () => {
  if (thinking && worker) worker.postMessage("stop");

  thinking = false;
  gameStarted = false;
  chess = new Chess();
  history = [];
  selected = null;
  legalTargets = [];

  $("game").classList.add("hidden");
  $("setup").classList.remove("hidden");
});

$("backSetup").addEventListener("click", () => {
  $("newGame").click();
});

window.addEventListener("beforeunload", () => {
  if (worker) worker.terminate();
});
              
