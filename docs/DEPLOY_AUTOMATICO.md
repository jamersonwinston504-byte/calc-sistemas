# Deploy Automático (GitHub Actions + Firebase Hosting)

O workflow `.github/workflows/deploy-hosting.yml` publica automaticamente o Calc Sistemas (`app.calcsistemas.com.br` / site `calc-ca4f8`) sempre que houver um merge/push na branch `main` (ou manualmente na aba **Actions** do GitHub).

## Configuração única (via `FIREBASE_TOKEN` — funciona mesmo quando o Google Cloud bloqueia chaves JSON)

### 1. Gerar o token no seu terminal
Na pasta do projeto, rode:
```cmd
firebase login:ci
```
Faça login no navegador com a sua conta Google do Firebase e copie o token `1//...` que aparecer no terminal.

### 2. Salvar como Secret no GitHub
1. Abra: https://github.com/jamersonwinston504-byte/calc-sistemas/settings/secrets/actions/new
2. Em **Name**, digite exatamente:
   ```
   FIREBASE_TOKEN
   ```
3. Em **Secret**, cole o token `1//...` gerado no passo 1.
4. Clique em **Add secret**.

*(O workflow também aceita `FIREBASE_SERVICE_ACCOUNT_CALC_CA4F8` caso uma conta de serviço com chave JSON seja habilitada no futuro.)*

### 3. (Opcional) Variável do Monitor Fiscal
Quando o Monitor Fiscal estiver em produção, adicione a URL em **Settings > Secrets and variables > Actions > Variables** com o nome `VITE_MONITOR_FISCAL_API_URL`.
