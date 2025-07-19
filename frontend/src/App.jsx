import { Outlet } from "react-router-dom";

export default function App() {
  return (
    <div style={{ height: "100vh", width: "100vw" }}>
      <Outlet />
    </div>
  );
}
