# Tile licensing and attribution

Checked 2026-11-03. Attribution is set in `frontend/src/map/mapData.ts` and shown by MapLibre's default attribution control (`MapShell.tsx` does not disable it).

## PNOA orthophoto (IGN / CNIG WMTS)

- Endpoint: `https://www.ign.es/wmts/pnoa-ma`
- Licence: CC BY 4.0 (IGN/CNIG open data; Orden FOM/2807/2015).
- Required attribution: visible next to the data, in the form `<product> <date> CC-BY 4.0 <producers>`; the IGN's own example for PNOA is `PNOA 2010-2013 CC-BY scne.es`. Used: `© Instituto Geográfico Nacional (IGN) - PNOA CC-BY 4.0 scne.es`.
- Usage limits: none published for the public WMTS (service metadata states no public-access limitations). No SLA; discuss heavy production traffic with the CNIG.
- Sources: https://www.ign.es/resources/licencia/Condiciones_licenciaUso_IGN.pdf , https://www.idee.es/csw-codsi-idee/srv/api/records/spaignwmts_pnoa-ma

## Mapterhorn terrain tiles (DEM)

- Endpoint: `https://tiles.mapterhorn.com/tilejson.json` (the tilejson already returns an `attribution` field; we also set it explicitly).
- Licence: code BSD-3; terrain data is a mix of open-data sources, listed at https://mapterhorn.com/attribution and https://download.mapterhorn.com/attribution.json.
- Required attribution: `© Mapterhorn`, linking to https://mapterhorn.com/attribution.
- Usage limits: none documented on mapterhorn.com (hosting donated by Cloudflare). Not verified for heavy traffic; self-host from https://download.mapterhorn.com if needed.
- Sources: https://mapterhorn.com/ , https://mapterhorn.com/attribution , https://mapterhorn.com/data-access
