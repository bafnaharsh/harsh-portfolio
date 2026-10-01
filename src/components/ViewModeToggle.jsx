import React, { useEffect, useRef, useState } from "react";
import { VIEW_AGENT, VIEW_HUMAN } from "../hooks/useViewMode";
import "../styles/ViewModeToggle.css";

const MODE_GAME = "game";

// One pill, three ways to see the portfolio: the page, the markdown an AI
// agent reads, or the platform game played on top of the page. Game is only
// offered where it works (CSS hides it on phones).
const OPTIONS = [
  { value: VIEW_HUMAN, label: "Human" },
  { value: VIEW_AGENT, label: "Agent" },
  { value: MODE_GAME, label: "Game" },
];

// Fixed pill, bottom-centre. A radiogroup: arrow keys move, Enter/Space
// select. While the game runs it owns the keyboard (arrows move, space
// jumps), so the pill stops reacting to keys and Escape is the way out.
const ViewModeToggle = ({ view, onChange, gameActive = false, onGameChange, dim = false }) => {
  const buttonRefs = useRef([]);
  const [showInfo, setShowInfo] = useState(false);
  const mode = gameActive ? MODE_GAME : view;
  const activeIndex = OPTIONS.findIndex((o) => o.value === mode);

  useEffect(() => {
    if (!gameActive) return undefined;
    const onKey = (e) => {
      if (e.key === "Escape") onGameChange?.(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [gameActive, onGameChange]);

  const select = (index) => {
    const next = OPTIONS[(index + OPTIONS.length) % OPTIONS.length];
    if (next.value === MODE_GAME) {
      if (gameActive) {
        onGameChange?.(false);
        return;
      }
      if (view !== VIEW_HUMAN) onChange(VIEW_HUMAN);
      onGameChange?.(true);
      // Hand the keyboard to the game: a focused button would also fire on Space.
      buttonRefs.current[index]?.blur();
      return;
    }
    if (gameActive) onGameChange?.(false);
    if (next.value !== view) onChange(next.value);
    buttonRefs.current[OPTIONS.indexOf(next)]?.focus();
  };

  const onKeyDown = (event) => {
    if (gameActive) return;
    switch (event.key) {
      case "ArrowRight":
      case "ArrowDown":
        event.preventDefault();
        select(activeIndex + 1);
        break;
      case "ArrowLeft":
      case "ArrowUp":
        event.preventDefault();
        select(activeIndex - 1);
        break;
      case "Home":
        event.preventDefault();
        select(0);
        break;
      case "End":
        event.preventDefault();
        select(OPTIONS.length - 1);
        break;
      default:
    }
  };

  const live =
    mode === MODE_GAME ? "Game mode: arrow keys move, space jumps, Escape exits" : mode === VIEW_AGENT ? "Agent view: markdown profile" : "Human view";

  return (
    <div
      className={`view-toggle${dim && !gameActive ? " view-toggle--dim" : ""}`}
      data-view-toggle
      data-view={view}
      data-mode={mode}
    >
      <div className="view-toggle-row">
        <div className="view-toggle-group" role="radiogroup" aria-label="How to view this portfolio" onKeyDown={onKeyDown}>
          <span className="view-toggle-indicator" aria-hidden="true" />
          {OPTIONS.map((option, i) => {
            const checked = option.value === mode;
            const isGame = option.value === MODE_GAME;
            return (
              <button
                key={option.value}
                ref={(el) => (buttonRefs.current[i] = el)}
                type="button"
                role="radio"
                aria-checked={checked}
                tabIndex={gameActive ? -1 : checked ? 0 : -1}
                className={`view-toggle-option${checked ? " view-toggle-option--active" : ""}${
                  isGame ? ` game-toggle-btn${gameActive ? " game-toggle-btn--on" : ""}` : ""
                }`}
                title={isGame ? (gameActive ? "Disable game mode" : "Enable game mode") : undefined}
                onClick={() => select(i)}
              >
                <span className="view-toggle-dot" aria-hidden="true" />
                <span className="view-toggle-label">{option.label}</span>
              </button>
            );
          })}
        </div>
        {gameActive && (
          <button
            type="button"
            className="game-info-btn"
            aria-label="How to play"
            onMouseEnter={() => setShowInfo(true)}
            onMouseLeave={() => setShowInfo(false)}
            onFocus={() => setShowInfo(true)}
            onBlur={() => setShowInfo(false)}
          >
            i
          </button>
        )}
      </div>
      {showInfo && gameActive && (
        <div className="robot-game-info">
          <div className="robot-game-info-title">how to play</div>
          <div className="robot-game-info-row">
            <span className="robot-game-key">left/right</span>
            <span>move</span>
          </div>
          <div className="robot-game-info-row">
            <span className="robot-game-key">space</span>
            <span>jump</span>
          </div>
          <div className="robot-game-info-row">
            <span className="robot-game-key">scroll</span>
            <span>explore</span>
          </div>
          <div className="robot-game-info-row">
            <span className="robot-game-key">esc</span>
            <span>exit</span>
          </div>
          <div className="robot-game-info-goal">collect your scattered brain cells</div>
        </div>
      )}
      <span className="view-toggle-live" aria-live="polite">
        {live}
      </span>
    </div>
  );
};

export default ViewModeToggle;
