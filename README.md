# Zendesk Toolkit

**v0.2.0** · [OAuth setup, five-resource inventory and HTML reports | Guia em português](INVENTORY.md)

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
