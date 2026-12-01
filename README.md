# Toma Essa!

Aplicação para acompanhar medicamentos e registros de saúde de várias pessoas em uma conta. Usa GitHub Pages para hospedar a interface e Supabase para autenticação e dados.

## O que já está configurado

- Projeto Supabase **Toma Essa**, na organização pessoal `jessysilva-coder` (região São Paulo).
- Tabelas, chaves estrangeiras, índices e políticas RLS instalados; cada conta acessa somente os próprios dados.
- URL e **chave publicável** em `src/config.js`. Essa chave é própria para uso no navegador. Nenhuma chave secreta está no projeto.
- Login/cadastro por e-mail e senha, pessoas acompanhadas, medicamentos, agendamentos, registro de doses, estoque, consultas, saúde, mapa de 7 dias e resumo PDF.
- Workflow do GitHub Pages em `.github/workflows/pages.yml`.

## Subir no GitHub

1. Crie um repositório público chamado `toma-essa` em [jessysilva-coder](https://github.com/jessysilva-coder). Se usar outro nome, o workflow ajusta automaticamente o caminho do Pages.
2. Extraia o ZIP do projeto e envie **o conteúdo da pasta** para a raiz do repositório, incluindo a pasta oculta `.github` e `pnpm-lock.yaml`. Não envie o ZIP fechado nem a pasta `node_modules`.
3. Em **Settings → Pages → Build and deployment**, escolha **GitHub Actions**. O workflow publica em `https://jessysilva-coder.github.io/toma-essa/` se esse for o nome escolhido.
4. No [Supabase Auth URL Configuration](https://supabase.com/dashboard/project/amicdhckgjmjfkaifovf/auth/url-configuration), defina a **Site URL** como a URL publicada e inclua essa mesma URL em **Redirect URLs**. Isso permite confirmar o cadastro por e-mail e recuperar a senha.
5. Em **Authentication → Providers → Email**, mantenha e-mail/senha habilitado. O Supabase pode exigir confirmação de e-mail antes do primeiro login.

## Rodar localmente

```bash
pnpm install --frozen-lockfile
pnpm dev
```

Para compilar e testar:

```bash
pnpm test
pnpm build
```

O SQL de instalação está em `supabase/schema.sql`. Ele já foi aplicado ao projeto acima. A quantidade em estoque é calculada como quantidade inicial + reposições − doses marcadas como tomadas. Marcar uma dose como pulada não reduz o estoque; mudar o registro de tomada para pulada devolve a quantidade ao saldo calculado.

Os horários recorrentes são cadastrados no fuso horário do dispositivo no momento da criação do agendamento. Os avisos de atraso aparecem ao abrir o app; o app não envia notificações quando o navegador está fechado.
