# BRLS Corrida (em breve)

Corrida de pessoa para pessoa, paga em BRLS: o passageiro trava o valor num contrato e o motorista recebe ao chegar ao destino. Sem intermediário ficando com a maior parte.

**Situação: pausado.** A corrida saiu da carteira BRLS em 2 de dezembro de 2026. Na Caixa Forte ela aparece como "em breve". Este repositório guarda o que já foi feito e está aberto para quem quiser ajudar a terminar.

## Por que pausou

O app não tem como conferir se quem dirige tem CNH válida, carro em dia e seguro. Colocar motoristas sem essa conferência é um risco jurídico grande para quem mantém o app e um risco real para quem anda. Até isso ter uma resposta boa, a corrida não volta.

## O que já existe (pasta `legado/`)

Código tirado da carteira BRLS ([digitalrobertlima/xBRL](https://github.com/digitalrobertlima/xBRL)). Serve de referência: não roda sozinho, porque depende do resto da carteira.

| Arquivo | O que tem |
| --- | --- |
| `legado/corrida.js` | Categorias (Moto, Pop, Plus), tarifas editáveis (base + km + minuto), texto público da corrida (só bairros e um ponto de embarque arredondado), contraproposta. |
| `legado/rota.js` | Distância e tempo pela rua (OSRM), com estimativa em linha reta se o serviço não responder. |
| `legado/telas-corrida.js` | Telas: pedir corrida, motorista online com filtros, cadastro do carro, tarifas, ganhos, e a corrida em andamento que nunca se perde. |

Como funcionava, sem contrato novo: a corrida é um trabalho **presencial** do contrato `EscrowTrabalho` da rede BRLS, com vaga aberta. O endereço exato vai cifrado só para o motorista aprovado; o passageiro confirma o embarque; o motorista recebe com o código do destino. Cancelamento depois do aceite não depende de resposta do motorista (proposta assinada de graça + prazo do contrato).

## O que falta resolver

1. **Conferir o motorista sem um servidor central:** CNH, documento do carro e seguro. Talvez um atestado assinado por quem já confere (autoescola, despachante, cooperativa) e guardado na blockchain sem dados pessoais à mostra.
2. **Segurança do passageiro:** compartilhar a corrida com alguém de confiança e botão de emergência que funcionem mesmo com o app fechado.
3. **Rotas sem abusar de serviço público:** o servidor público do OSRM é só demonstração. Uma corrida de verdade precisa de rota própria ou paga, ou de muita economia de pedidos.
4. **Achar motorista perto sem expor a localização de ninguém.**
5. **Regras de cada cidade** para transporte por aplicativo.

## Como vai entrar na Caixa Forte

Como um app independente, no mesmo modelo que qualquer desenvolvedor pode usar: o app roda numa janela própria e pede à carteira para assinar, sem nunca ver a chave. O passo a passo para criar um app está em [`DESENVOLVEDORES.md` no repositório xBRL](https://github.com/digitalrobertlima/xBRL/blob/main/DESENVOLVEDORES.md).

## Venha construir com a gente

Escolha um dos problemas acima e abra uma *issue* aqui contando a sua ideia, ou mande um *pull request*. Todo o código é aberto.
