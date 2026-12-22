# Zendesk Toolkit 0.2.0 | Read-only inventory

[Português](#guia-em-português) · Python 3.10+ · Standard library only

## Quick start

Use two Zendesk Support accounts where you are authorized to inspect settings.
In each Admin Center under Apps and integrations → APIs → OAuth clients,
register a **public** OAuth client for this local tool. Set the exact redirect
URL to **http://127.0.0.1:8765/callback**. Copy the client identifier, not a secret.
Use an administrator for comparable visibility. Run locally on the same computer
as your browser, from the repository root. Replace the example subdomains and
client identifiers. Use a private folder outside the repository for outputs.

    python toolkit.py snapshot sandbox-example --client-id toolkit_sandbox --out ../sandbox.json
    python toolkit.py snapshot production-example --client-id toolkit_production --out ../production.json
    python toolkit.py diff ../sandbox.json ../production.json --html ../review.html

Each snapshot opens a browser. Approve the read scope within three minutes.
The only POST exchanges the authorization code for an OAuth token using PKCE.
Configuration calls use GET. Tokens stay in process memory. Reauthorize per run.
No refresh or revocation is performed. Revoke access in Zendesk when appropriate.
A snapshot requests read access, which can cover more data than this tool queries.
Do not share the terminal login URL or callback URL.

## What to review

The tool reads triggers, automations, macros, groups and ticket fields visible
to the caller. It does not retrieve ticket conversations or edit either environment.
A successful call is not proof of full admin visibility. Pagination is not atomic.
Run while configuration is stable. Compare like-for-like permissions.

- JSON results go to stdout. Optional HTML is standalone. Outputs are never overwritten.
- Exit 0 means no detected differences, 1 means review required, 2 means an error.
- Names are case sensitive. Renames become two entries, duplicates are ambiguous.
- TriggerDiff compares active state, position, all/any conditions and ordered actions.
  Use --map examples/map.json only after replacing sample mappings with verified values.
  Mapping applies exclusively to trigger condition/action scalar values.
- Other resources ignore top-level id, url, created_at and updated_at.
  Nested IDs, array order and account-specific values may produce differences.
- Snapshots contain raw configuration, potentially including private text, URLs,
  personal data and secrets. Keep snapshots and reports private. Reports include
  titles and field names, but omit changed values. Never commit real exports.

## Guia em português

Cadastre um cliente OAuth público em cada ambiente com a URL de retorno acima.
Execute os dois comandos snapshot no computador do navegador, substituindo os
subdomínios e identificadores. Autorize a leitura em cada conta. Execute diff e
abra o HTML localmente. A origem é o primeiro arquivo. Confira itens exclusivos,
alterações e títulos ambíguos. Valide permissões e IDs antes de interpretar o resultado.
Os dados completos ficam nos arquivos JSON. Guarde-os fora do repositório.
A ferramenta não altera configurações. Se ocorrer erro, verifique permissões,
porta local 8765, URL de retorno e limites da API. Use nomes novos para repetir.

## Offline demo and validation

Run the original trigger-only example in README.md, or exercise the full comparison
without Zendesk credentials using these synthetic snapshots from the test suite.

    python -c "from test_toolkit import demo; from toolkit import save, canonical; [save('../demo-'+s+'.json',canonical(demo(s))) for s in ('source','target')]"
    python toolkit.py diff ../demo-source.json ../demo-target.json --map examples/map.json --html ../demo.html
    python -m unittest -v

Expect a changed Returns trigger, Support only in source, VIP only in target,
and matches for Billing and Service. The tests simulate API responses.
Live tenant validation remains pending.

[OAuth documentation](https://support.zendesk.com/hc/en-us/articles/4408845965210-Using-OAuth-authentication-with-your-application)
· [Zendesk API](https://developer.zendesk.com/api-reference/ticketing/introduction/)
