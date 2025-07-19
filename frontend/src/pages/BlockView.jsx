import { Viewer, Entity } from "resium";
import { Cartesian3 } from "cesium";
import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";

export default function BlockView() {
  const { id } = useParams();
  const [block, setBlock] = useState(null);

  useEffect(() => {
    fetch(`/block/${id}`)
      .then(res => res.json())
      .then(data => {
        setBlock(data);
      });
  }, [id]);

  if (!block) return <div>Cargando...</div>;

  const { coordinates } = block.point;

  return (
    <>
      <div style={{ padding: "1rem" }}>
        <h2>{block.name}</h2>
        <p>Longitud: {coordinates[0]}</p>
        <p>Latitud: {coordinates[1]}</p>
        <p>Mesh file: {block.mesh_file}</p>
      </div>
      <Viewer full>
        <Entity
          name={block.name}
          position={Cartesian3.fromDegrees(coordinates[0], coordinates[1], 0)}
          model={{ uri: block.mesh_file }}
        />
      </Viewer>
    </>
  );
}

