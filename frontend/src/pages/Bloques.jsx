import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

export default function Bloques() {
  const [blocks, setBlocks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    const fetchBlocks = async () => {
      try {
        const response = await fetch("/api/block/list");
        if (!response.ok) {
          throw new Error(`HTTP error! status: ${response.status}`);
        }
        const data = await response.json();
        setBlocks(data);
      } catch (err) {
        setError(err.message);
        console.error("Error fetching blocks:", err);
      } finally {
        setLoading(false);
      }
    };

    fetchBlocks();
  }, []);

  if (loading) return <div style={{ padding: "2rem" }}>Cargando bloques...</div>;
  if (error) return <div style={{ padding: "2rem" }}>Error: {error}</div>;

  return (
    <div style={{ padding: "2rem" }}>
      <h1>Lista de Bloques</h1>
      {blocks.length === 0 ? (
        <p>No hay bloques disponibles.</p>
      ) : (
        <ul style={{ listStyle: "none", padding: 0 }}>
          {blocks.map(b => (
            <li key={b.id} style={{ margin: "0.5rem 0" }}>
              <Link 
                to={`/bloques/${b.id}`} 
                style={{
                  textDecoration: "none",
                  color: "#007bff",
                  fontSize: "1.1rem"
                }}
              >
                {b.name}
              </Link>
              {b.mesh_file && <span> (Tiene archivo de malla)</span>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}