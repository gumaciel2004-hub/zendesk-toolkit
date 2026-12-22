# Zendesk Toolkit Web 0.3.0 beta

[Open demo](https://zendesk-toolkit-gm.vercel.app/). Independent project. Synthetic data only on startup.
Run tests with `node --test web/test.mjs` on Node 24. Deploy the web directory as the Vercel root with no framework. The Python CLI remains independent.

## Teste na sandbox

1. Cadastre um cliente OAuth público na Central de administração com escopo read. Use a URL exata exibida em Conectar, incluindo a barra final. Mantenha o cliente da CLI separado.
2. Informe o subdomínio e o identificador público. Autorize no Zendesk na mesma aba. Verifique as contagens com as mesmas permissões. O escopo read pode permitir acesso mais amplo que os cinco recursos consultados.
3. Em Ambientes, salve o inventário do destino em local privado. Conecte a origem e importe o destino. Também é possível importar dois JSON do Toolkit v0.2 (schema 1, até 25 MB cada).
4. Compare os resultados com a Central de administração. Os nomes devem coincidir exatamente. A versão web não remapeia IDs. Alterações durante a coleta, diferenças de acesso e IDs internos podem afetar a comparação.

A função na Vercel troca o código PKCE por um token de leitura. O navegador lê as configurações diretamente no Zendesk. A aplicação não grava tokens em disco. O estado temporário do fluxo fica em sessionStorage. A limpeza da página não revoga a autorização. Revogue no Zendesk quando necessário. Nunca publique inventários, códigos ou credenciais.

A auditoria compara condições idênticas em gatilhos ativos e identifica ações iguais ou atribuições divergentes em campos selecionados. Não simula a execução. Valide em sandbox antes de realizar alterações. Em 22/12/2026, validamos o OAuth com PKCE, a coleta dos cinco tipos de configuração e a tela de auditoria em uma instância de desenvolvimento. O teste da versão web não incluiu a CLI nem a migração entre contas.
