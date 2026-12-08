import { useState } from "react";
import Lobby from "./components/Lobby";
import VideoRoom from "./components/VideoRoom";
import "./App.css";

export default function App() {
  const [session, setSession] = useState(null);

  return (
    <div className="app-container">
      {!session ? (
        <Lobby onJoin={(data) => setSession(data)} />
      ) : (
        <VideoRoom session={session} onLeave={() => setSession(null)} />
      )}
    </div>
  );
}