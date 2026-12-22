# Zendesk Toolkit

**Web v0.3.0 beta** · [Try the live demo](https://zendesk-toolkit-gm.vercel.app/) · [Guia em português](web/README.md) · [Python CLI v0.2.0](INVENTORY.md) · [MIT](LICENSE)

Review Zendesk Support configurations before a migration. Find duplicate triggers, investigate competing assignments and compare two inventories without updating tickets or business rules. Independent community project.

![Illustrated demo showing 20 configurations, two alerts and three differences](web/overview.svg)

## Try it in two minutes

1. Open the [demo](https://zendesk-toolkit-gm.vercel.app/) on a phone or desktop. It starts with two synthetic inventories. No Zendesk login is needed.
2. Choose **Auditoria**. Faturamento and Cobrança repeat an action. Priorizar VIP and Triagem VIP assign different groups under the same conditions.
3. Choose **Comparar**. Find one changed trigger, one missing macro and one new group. Search for Faturamento to isolate the changed trigger.
4. To use your own snapshots, select **Ambientes → Importar origem JSON** and then **Comparar → Importar destino**. Use complete schema 1 exports from the CLI or web app.

| Workflow | Web beta | Python CLI |
|---|---|---|
| Inventory | OAuth PKCE or JSON import | OAuth PKCE |
| Compare triggers, automations, macros, groups and ticket fields | Searchable results | JSON and HTML reports |
| Check duplicate triggers and competing assignments | Active triggers with identical conditions | Use the web app |
| Map scalar trigger IDs | Use the CLI | Optional mapping file |

## Scope and privacy

The web demo and file comparison run in the browser. For live access, a Vercel function exchanges an OAuth code for a read token. The browser uses the token to fetch configuration directly from Zendesk. The read scope can cover more than these five resources. Use an authorized sandbox first. On 2026-12-22, the web beta completed a live test in one development account. The browser completed OAuth with PKCE, loaded all five resource types and displayed the trigger audit. This test did not cover cross-account migration or the Python CLI.

Only exact condition sets are grouped. Trigger order and ticket changes can affect actual behavior. Review findings manually. Matching across environments uses exact titles or names. Renames and differing internal IDs can produce apparent differences. Keep exports private.

## Development

Run the following commands from the repository root with Python 3.10+ and Node.js 24. No external packages are required.

```sh
python3 -m unittest
node --test web/test.mjs
python3 -m http.server 8080 --bind 127.0.0.1 --directory web/public
```

The local static server supports the demo and file imports. Deploy the web directory to Vercel for the OAuth function. See the [setup guide](web/README.md). Please report issues using synthetic examples and include expected and actual results.

## Para consultores Zendesk

Abra a demonstração e selecione **Auditoria** para conferir duas regras duplicadas e um possível conflito de grupo. Em **Comparar**, revise as diferenças entre sandbox e produção. A demonstração usa dados fictícios. O Toolkit não aplica mudanças nem restaura backups.

## TriggerDiff

Compare two local exports of Zendesk Support ticket triggers before a migration.
Python 3.10+, standard library only. No network, login or write access.
Independent community project. Not affiliated with Zendesk.

## Quick start

From this directory, run the synthetic example (on Windows, replace python3 with py).

    python3 triggerdiff.py examples/source.json examples/target.json --map examples/map.json

| Title | Result | Interpretation |
|---|---|---|
| Billing | matched | The map translates group 101 to 901 |
| Returns | changed | Disabled in target and routed to 902 instead of 901 |
| Support | source_only | Missing from target or renamed |
| VIP | target_only | New in target or renamed |

Use --json for machine-readable rows. Exit codes are 0 for matches only, 1 for differences or ambiguity (expected in the demo), 2 for input errors.

## Comparing your exports

1. Collect complete [List Triggers](https://developer.zendesk.com/api-reference/ticketing/business-rules/triggers/) results from each environment. Include inactive triggers. Combine all pages into one JSON array per environment, or use a complete object with a triggers array. Keep exports outside this repository.
2. Optionally create a JSON map like examples/map.json after verifying group identities. Keys are field names and then source values. Destination values must match target JSON types. Only scalar strings and integers are mapped, in conditions and actions. Missing mappings leave values unchanged.
3. Run the command above with your paths. Compare without the map first to check raw differences. Inspect changed rules in the admin UI before deploying anything.

Matching is by exact title. Duplicate titles are ambiguous. Conditions are compared without regard to order within all and any. Action order matters. Position is compared when supplied, and is unknown if absent on both sides. The tool ignores metadata, trigger IDs, category placement and dependencies outside the supplied fields. Renames appear as two entries. It cannot prove behavioral equivalence or detect missing pages after pagination markers are discarded.

## Segurança e uso em português

Compare os arquivos de origem e destino localmente. A demonstração acima funciona sem credenciais. O mapa de IDs evita sinalizar como alteração um grupo equivalente em duas instâncias. Revise as diferenças na Central de administração antes da migração. O relatório inclui títulos, que podem ser confidenciais. Nunca publique exportações, relatórios reais, tokens ou dados de clientes.

## Contributing

Run python3 -m unittest -v from the project root. For a bug report, include a minimal synthetic example, expected result and Python version. Add regression tests with any behavior change. Ideas for future contributions include category order, field-ID mapping and localized reports. See LICENSE for MIT terms.
