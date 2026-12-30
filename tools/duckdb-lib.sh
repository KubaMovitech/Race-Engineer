#!/bin/sh
# Rifà bridge/duckdb/duckdb.mjs, il lettore dei file .duckdb servito dal programma (bridge/duckdb.go).
# Serve solo quando si cambia versione: aggiornare anche DUCK_VER in app/duck.js e le impronte in bridge/duckdb.go.
set -e
V=${1:-1.32.0}; R=$(cd "$(dirname "$0")/.." && pwd); T=$(mktemp -d); cd "$T"
npm init -y >/dev/null; npm i --no-audit --no-fund --silent esbuild@0.25.10 "@duckdb/duckdb-wasm@$V"
echo 'export {AsyncDuckDB,VoidLogger} from "@duckdb/duckdb-wasm";' > in.mjs
npx esbuild in.mjs --bundle --format=esm --minify --platform=browser --target=es2022 --outfile=out.mjs
A=$(node -p "require('./node_modules/apache-arrow/package.json').version")
{ printf '/* Lettore dei file .duckdb: @duckdb/duckdb-wasm %s (licenza MIT) con apache-arrow %s (licenza Apache 2.0) e flatbuffers (Apache 2.0),\n   uniti in un file solo da tools/duckdb-lib.sh. Non modificare a mano. */\n' "$V" "$A"; cat out.mjs; } > "$R/bridge/duckdb/duckdb.mjs"
echo "impronte per bridge/duckdb.go:"; (cd node_modules/@duckdb/duckdb-wasm/dist && sha256sum duckdb-eh.wasm duckdb-browser-eh.worker.js)
