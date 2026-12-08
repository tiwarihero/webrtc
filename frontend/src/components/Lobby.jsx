import { useState } from "react";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";

export default function Lobby({ onJoin }) {
  const [name, setName] = useState("");
  const [role, setRole] = useState("User");
  const [roomId, setRoomId] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleGenerateRoom = async () => {
    setError("");
    setLoading(true);
    try {
      const res = await fetch(`${API_URL}/api/rooms`, { method: "POST" });
      if (!res.ok) throw new Error("Server error");
      const data = await res.json();
      setRoomId(data.roomId);
    } catch {
      setError("Could not reach backend to generate Room ID.");
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!name.trim() || !roomId.trim()) {
      setError("Please enter both your name and a Room ID.");
      return;
    }
    setError("");
    onJoin({ name: name.trim(), role, roomId: roomId.trim() });
  };

  return (
    <main className="card">
      <h1>Video Consultation</h1>
      <p className="subtitle">1-on-1 WebRTC Call</p>

      <form onSubmit={handleSubmit}>
        <div className="field">
          <label htmlFor="name">Your Name</label>
          <input
            id="name"
            type="text"
            placeholder="e.g., Alex"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </div>

        <div className="field">
          <label htmlFor="role">Your Role</label>
          <select
            id="role"
            value={role}
            onChange={(e) => setRole(e.target.value)}
          >
            <option value="User">User</option>
            <option value="Specialist">Specialist (Doctor / Trainer)</option>
          </select>
        </div>

        <div className="field">
          <label htmlFor="roomId">Room ID</label>
          <div className="row">
            <input
              id="roomId"
              type="text"
              placeholder="Enter or generate ID"
              value={roomId}
              onChange={(e) => setRoomId(e.target.value)}
            />
            <button
              type="button"
              className="btn-secondary"
              onClick={handleGenerateRoom}
              disabled={loading}
            >
              {loading ? "..." : "Generate"}
            </button>
          </div>
        </div>

        <button type="submit" className="btn-primary">
          Join Call
        </button>

        {error && <p className="error">{error}</p>}
      </form>
    </main>
  );
}