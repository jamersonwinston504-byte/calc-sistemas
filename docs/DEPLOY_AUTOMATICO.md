# Deploy Automático (GitHub Actions + Firebase Hosting)

O workflow `.github/workflows/deploy-hosting.yml` publica automaticamente o Calc Sistemas (`app.calcsistemas.com.br` / site `calc-ca4f8`) sempre que houver um merge/push na branch `main` (ou manualmente na aba **Actions** do GitHub).

## Configuração única (2 minutos)

### 1. Gerar a chave de conta de serviço no Firebase
1. Abra o Console do Firebase: https://console.firebase.google.com/project/calc-ca4f8/settings/serviceaccounts/adminsdk
2. Clique em **Gerar nova chave privada** (*Generate new private key*) e confirme.
3. Um arquivo `.json` será baixado no seu computador. Abra-o no Bloco de Notas e copie **todo o conteúdo** (do `{` inicial ao `}` final).

### 2. Salvar como Secret no GitHub
1. Abra: https://github.com/jamersonwinston504-byte/calc-sistemas/settings/secrets/actions/new
2. Em **Name**, digite exatamente:
   ```
   FIREBASE_SERVICE_ACCOUNT_CALC_CA4F8
   ```
3. Em **Secret**, cole todo o conteúdo do arquivo `.json` baixado no passo 1.
4. Clique em **Add secret** e apague o arquivo `.json` da sua pasta Downloads por segurança.

### 3. (Opcional) Variável do Monitor Fiscal
Quando o Monitor Fiscal estiver em produção, adicione a URL em **Settings > Secrets and variables > Actions > Variables** com o nome `VITE_MONITOR_FISCAL_API_URL`.

---

## Como funciona depois de configurado
- Todo **merge na `main`** dispara automaticamente:
  1. `npm ci`
  2. Geração automática do `.env` com as configurações Web do projeto `calc-ca4f8`
  3. `npm run lint` (`tsc --noEmit`) + `npm run build` (`vite build`)
  4. `firebase deploy --only hosting:calc-ca4f8`
- Também é possível disparar manualmente em **Actions > Deploy Automático — Calc Sistemas (Hosting) > Run workflow**.
