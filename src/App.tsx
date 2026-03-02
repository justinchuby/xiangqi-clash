import { useAppMode } from "./hooks/useAppMode";

function App() {
  const { mode, isDetecting } = useAppMode();

  if (isDetecting) {
    return (
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          minHeight: "100vh",
          color: "var(--text-secondary)",
          fontSize: "18px",
        }}
      >
        Summoning the ancient strategists...
      </div>
    );
  }

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        minHeight: "100vh",
        gap: "16px",
      }}
    >
      <h1
        style={{
          fontSize: "32px",
          fontWeight: 800,
          color: "var(--text-primary)",
        }}
      >
        🏯 Xiangqi Clash
      </h1>
      <p style={{ color: "var(--text-secondary)", fontSize: "14px" }}>
        Mode: {mode === "full" ? "⚡ Full (LLM + Engine)" : "🎯 Engine Only"}
      </p>
    </div>
  );
}

export default App;
