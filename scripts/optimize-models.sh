#!/usr/bin/env bash
# Write a web-ready model.opt.glb next to every block's model.glb (original untouched).
# Defaults keep a block light enough to load on a laptop: ~100k triangles, 1024px texture.
# shortcut: env vars only; meant to become a setting the site admin can change from the web UI.
set -euo pipefail
export LC_ALL=C  # awk must print "0.2", not a locale "0,2"

MODELS_DIR="${MODELS_DIR:-$(dirname "$0")/../3dmodels}"
MAX_TRIANGLES="${MODEL_MAX_TRIANGLES:-100000}"
TEXTURE_SIZE="${MODEL_TEXTURE_SIZE:-1024}"
GLTF="npx -y @gltf-transform/cli@4.1.1"

find "$MODELS_DIR" -name model.glb -not -path '*/tiles/*' -print0 | while IFS= read -r -d '' src; do
  out="$(dirname "$src")/model.opt.glb"
  # Sum glPrimitives (column 5) over TRIANGLES rows of the mesh table.
  tris=$(NO_COLOR=1 $GLTF inspect "$src" --format csv 2>/dev/null | awk -F, '$3=="TRIANGLES"{s+=$5} END{print s+0}')
  ratio=$(awk -v t="$tris" -v m="$MAX_TRIANGLES" 'BEGIN{r = t > m ? m / t : 1; printf "%.4f", r}')
  echo "$src: $tris triangles -> ratio $ratio, texture ${TEXTURE_SIZE}px"
  $GLTF optimize "$src" "$out" --compress meshopt --texture-compress webp \
    --texture-size "$TEXTURE_SIZE" --simplify-ratio "$ratio" --simplify-error 0.01 \
    --flatten false --join false  # keep the pedra_transform node (backend/app/glb.py)
done
