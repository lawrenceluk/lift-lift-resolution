#!/bin/bash
# Generate one raw exercise sheet with Codex's built-in image_generation, which
# runs under Lawrence's ChatGPT plan (codex auth_mode=chatgpt; no API key, no
# per-image charge). Same route as the PT illustrations (pt-sprites-20261114).
#
# usage: exercise-art/gen.sh <key> [<key> ...]      keys come from specs.json
#   PAR=3 runs keys in parallel; GEN_TIMEOUT=600 is the per-sheet watchdog (s).
# Output: exercise-art/sheets/<key>.png (2x2 grid: start, middle, end, empty).
# Every sheet is conditioned on the same avatar-ref.png so the character holds.
set -uo pipefail
DIR="$(cd "$(dirname "$0")" && pwd)"
mkdir -p "$DIR/sheets"

one() {
  local key="$1" out="$DIR/sheets/$1.png" log="$DIR/sheets/$1.log" desc
  desc=$(python3 -c "import json,sys;print(next(e['desc'] for e in json.load(open(sys.argv[1])) if e['key']==sys.argv[2]))" "$DIR/specs.json" "$key") || { echo "FAIL $key (not in specs.json)"; return 1; }
  rm -f "$out"
  local prompt="Use your built-in image generation tool to create exactly ONE image, then save it to the absolute path $out (copy the generated PNG there). Do not write any other files and do not draw the image with code.

Image spec: a square 1024x1024 pixel-art exercise sprite sheet on a uniform 2x2 grid with a plain flat cream background (#FFF8EB), no grid lines, no labels, no text, no numbers, no arrows. The attached reference shows the character: LEFT figure = his identity (face, tan skin, messy black hair, crisp chunky pixel-art style); RIGHT figure = the exact outfit and rendering style to use (plain muted teal T-shirt, gray sweatpants, white sneakers). Ignore the band/jacket/backpack in the reference. Draw the SAME character, same scale, same palette, same camera angle in every cell (a strict side profile unless the movement says otherwise), whole body and all equipment fully visible inside its cell with margin. Equipment drawn simply in dark gray/black gym style.

Cells: top-left = START position, top-right = MIDDLE of the movement, bottom-left = END position. Bottom-right cell must be EMPTY cream background.

Movement (anatomically correct form, two arms, two legs, correct equipment): $desc"
  printf "%s" "$prompt" | perl -e 'alarm shift; exec @ARGV' "${GEN_TIMEOUT:-600}" \
    codex exec --skip-git-repo-check -s workspace-write -C "$DIR" --add-dir "$DIR/sheets" -i "$DIR/avatar-ref.png" >"$log" 2>&1
  if python3 -c "import struct,sys;d=open(sys.argv[1],'rb').read(24);assert d[:8]==b'\x89PNG\r\n\x1a\n';w,h=struct.unpack('>II',d[16:24]);assert w>=800 and 0.8<w/h<1.25" "$out" 2>/dev/null; then
    echo "OK $key"
  else
    echo "FAIL $key (see $log)"; return 1
  fi
}
export -f one; export DIR GEN_TIMEOUT
[ $# -gt 0 ] || { echo "usage: $0 <key> [<key> ...]"; exit 2; }
printf '%s\n' "$@" | xargs -P "${PAR:-3}" -I{} bash -c 'one "$@"' _ {}
