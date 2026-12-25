# Servidor MCP do Calc Sistemas (`calcMcp`)

O Calc Sistemas expõe um servidor **Model Context Protocol (MCP)** remoto sobre **Streamable HTTP** (`POST https://app.calcsistemas.com.br/mcp`) implementado na Cloud Function v2 `calcMcp` (`functions/src/calcMcp.ts`).

Ele permite conectar assistentes compatíveis com MCP (como o **Antigravity**) diretamente ao seu escritório no Calc Sistemas com isolamento multi-tenant (`officeId`), autenticação via Bearer Token, confirmação antes de gravações e trilha de auditoria (`auditoria_mcp`).

---

## 1. Gerar o token e configurar o Secret no Firebase

1. Gere um token forte (nunca reutilize senhas):
   ```bash
   openssl rand -hex 32
   ```
2. Descubra o seu UID de operador/escritório no Firebase Auth (ou no documento da coleção `usuarios`).
3. Configure o secret `CALC_MCP_TOKENS` no Firebase Functions:
   ```bash
   firebase functions:secrets:set CALC_MCP_TOKENS
   ```
   Quando solicitado, cole um JSON no formato abaixo (substituindo pelos seus valores reais):
   ```json
   [
     {
       "token": "calc_mcp_SEU_TOKEN_GERADO_AQUI",
       "officeId": "SEU_OFFICE_ID_NO_FIRESTORE",
       "operatorUid": "SEU_UID_FIREBASE_AUTH",
       "operatorName": "Jamerson Winston (MCP)",
       "scopes": ["read", "write"]
     }
   ]
   ```
   > **Dica de segurança:** para acesso somente leitura (consultas e relatórios sem permissão de alterar dados), use `"scopes": ["read"]`. Você pode cadastrar múltiplos tokens no mesmo array (por exemplo, um por escritório ou um para leitura e outro para operação).

---

## 2. Fazer o deploy

Na raiz do repositório `calc-sistemas`:

```bash
cd functions && npm install && npm test && cd ..
firebase deploy --only functions:calcMcp,hosting:calc-ca4f8
```

Após o deploy, o endpoint ficará disponível em:
- **URL principal (via Firebase Hosting):** `https://app.calcsistemas.com.br/mcp`
- **URL direta da Cloud Function:** `https://us-central1-<SEU_PROJECT_ID>.cloudfunctions.net/calcMcp`

---

## 3. Conectar no Antigravity

### Pelo arquivo `mcp_config.json` (App, IDE ou CLI)
Abra `~/.gemini/config/mcp_config.json` (ou no Antigravity App: **Plugins > Installed > MCP Servers > Copy Config File Path**; no layout *Knowledge Work*, mude **Settings > General > Interface Layout** para **Software Engineering**) e adicione:

```json
{
  "mcpServers": {
    "calc-sistemas": {
      "url": "https://app.calcsistemas.com.br/mcp",
      "headers": {
        "Authorization": "Bearer calc_mcp_SEU_TOKEN_GERADO_AQUI"
      }
    }
  }
}
```

Depois de salvar, inicie uma nova conversa no Antigravity para carregar as 26 ferramentas do Calc Sistemas.

---

## 4. Ferramentas disponíveis (26 tools)

### Painel & Visão Geral
- `resumo_operacional` — Panorama em tempo real: clientes ativos, obrigações atrasadas/próximas, processos parados, tarefas abertas, solicitações e ranking de pendências.

### Clientes & Equipe
- `buscar_clientes` — Filtra clientes por nome, CNPJ/CPF, código, status ou regime tributário.
- `obter_cliente` — Dados completos de um cliente + resumo de obrigações, processos, GED e solicitações.
- `criar_cliente` — Cadastra novo cliente com verificação de duplicidade de CNPJ/CPF *(requer confirmação)*.
- `listar_responsaveis` — Lista funcionários/responsáveis e departamentos.

### Obrigações & Guias
- `resumo_obrigacoes` — Totais e listas de atrasadas, vencendo hoje, próximos dias e aguardando cliente.
- `listar_obrigacoes` — Filtra por cliente, status, competência, período, prioridade, responsável ou departamento.
- `listar_guias_obrigacoes` — Lista guias anexadas ou obrigações ainda sem documento.
- `atualizar_obrigacao` — Atualiza status, vencimento, prioridade ou responsável *(requer confirmação)*.
- `concluir_obrigacao` — Conclui obrigação com registro de auditoria *(requer confirmação)*.
- `protocolar_obrigacao` — Gera protocolo `PROT-MCP-...`, conclui e opcionalmente envia ao Portal do Cliente *(requer confirmação)*.

### Processos (Workflows)
- `listar_processos` — Lista processos com progresso e etapas.
- `criar_processo` — Cria processo com etapas para cliente ativo *(requer confirmação)*.
- `atualizar_processo` — Atualiza status, responsável, prazo ou parecer *(requer confirmação)*.
- `concluir_etapa_processo` — Conclui etapa específica e finaliza o processo quando todas estiverem concluídas *(requer confirmação)*.

### GED
- `listar_documentos_cliente` — Lista documentos GED do cliente (`clientes/{id}/documentos` com fallback para `documentos`).

### Financeiro & DRE
- `resumo_financeiro` — Saldos por conta bancária, saldo total, receitas/despesas do período, inadimplência e DRE simplificado.
- `listar_movimentacoes_financeiras` — Lista receitas e despesas com filtros por tipo, status, conta, categoria, centro de custo e período.
- `criar_movimentacao_financeira` — Lança receita ou despesa *(requer confirmação)*.
- `baixar_movimentacao_financeira` — Marca lançamento como pago/recebido ou reabre como pendente *(requer confirmação)*.

### Tarefas do Escritório
- `listar_tarefas_escritorio` — Lista tarefas internas ou por cliente.
- `criar_tarefa_escritorio` — Cria nova tarefa interna ou vinculada a clientes *(requer confirmação)*.
- `atualizar_tarefa_escritorio` — Atualiza tarefa ou status de cliente dentro da tarefa *(requer confirmação)*.

### Solicitações de Documentos (Portal do Cliente)
- `listar_solicitacoes_documentos` — Lista solicitações pendentes, recebidas ou concluídas.
- `criar_solicitacao_documento` — Cria solicitação de documento no Portal do Cliente *(requer confirmação)*.
- `concluir_solicitacao_documento` — Conclui solicitação após conferência *(requer confirmação)*.

---

## 5. Exemplos de comandos no chat

Depois de conectado, basta escrever em português normal:
- *"Me dê o resumo operacional de hoje do escritório."*
- *"Quais obrigações estão em atraso da cliente Arquitetura com Carol?"*
- *"Mostre o resumo financeiro e o DRE deste mês no regime de competência."*
- *"Liste as receitas pendentes vencidas e dê baixa na mensalidade paga hoje."*
- *"Abra um processo de Alteração Contratual para o cliente X com 3 etapas."*
- *"Solicite o extrato bancário de 12/2026 no Portal do Cliente para a empresa Y."*
