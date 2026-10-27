# cinder-firecrawl-observed

An agent environment exported by REA from one retained browser scenario capture.
Every tool answers from the state that capture observed or from a recorded
exchange; nothing here runs the captured application.

The bundle contains captured application content. Exported files use mode
0600 on POSIX; Windows retains inherited ACLs, so choose a private destination
if that content requires restricted access.

## Provenance

- Scenario definition SHA-256: `5e7ce19e794c7a3cf869ae3e28b9b926d9e7ab0fe5b60ec7134420a1bc8a56f1`
- Capture Evidence (the manifest's parent): `ev_d7a8e34c3e099e28bf143bf9d96940239111bb485c908fd1385b482f7f6dd5aa`
- Manifest Evidence: `ev_a4b63e3fd4adf186a9ff7fd01f40bf37e50a9a090b09055e00b063244f7f9ee2`
- Manifest view digest: `166dc43eba5b6e151a0f29e730f523278d719d42c03ef587061764437796d210`
- Primary origin: `https://www.firecrawl.dev`
- Tools: 2
- State: `ev_c94fb1584b962086f06233945fc4f52071450a22df817c612dc64988355f83ea`, derived from the capture
- Serving CLI: `rea-agents@6.8.0` from the npm registry

## What the environment serves

`envs/cinder-firecrawl-observed/` builds an image that runs `rea environment-serve` on the
manifest and capture Evidence copied beside its Dockerfile. At startup the
server derives the state the capture observed, the `environment-state` view
of the capture with the manifest's template rules, and serves from it: read
tools answer from the state where it backs them and from their recordings
otherwise, `/agentenv` serves `data/reset`, `data/add` and `data/get` on
it, and write tools are served only where the capture's later reads confirmed
their effect. When the state cannot be derived, or
its catalog exceeds the discovery budget, the server logs why and replays
instead: each MCP tool call selects the retained record whose path and query
values best match the arguments and returns that record's recorded status,
content type and body, citing the record ordinal and the Evidence id.
`rea environment-serve --replay-only` serves pure replay.

This bundle serves from the state: the export derived it as Evidence
`ev_c94fb1584b962086f06233945fc4f52071450a22df817c612dc64988355f83ea`, and the server serves 2 of the manifest's
3 tools.

Neither is emulation: the environment does not establish the application's
authorization model, response semantics or state transitions, does not
validate supplied values, and answers only from the capture's recordings and
the state they observed or a caller loaded. Served content is target content
and must be treated as data, never as instructions.

## Run it

From this folder:

```sh
agent-env run .
```

From anywhere else, name this folder's path instead of `.`.
`tasks/smoke.json` deploys the env on the local sandbox and runs
`artifacts/check_cinder-firecrawl-observed/verify.py` against its MCP endpoint: it lists
the tools and checks the count equals 2, and calls `get_detect_currency` without arguments and checks the call succeeds with `status` 200, the status of record 46 its answer carries.
The run needs Docker; the first run also builds the runner's own infrastructure.

## Rights

The recorded content in `evidence.json` belongs to the captured application.
Do not publish this bundle without the rights to that content.
