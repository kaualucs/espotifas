# Inglês com música

Mostra a música que está tocando no seu Spotify (no celular ou no PC), com a barra de progresso andando em tempo real e a letra sincronizada. Abaixo de cada verso aparece a tradução, e cada palavra é clicável e tem uma cor: o quanto você a conhece. O painel lateral pergunta as palavras da música em cartões de arrastar, e as que você não domina viram flashcards.

## Como rodar

1. Tenha o Node 20.9 ou mais novo (`node -v` mostra a versão).
2. Copie o arquivo `.env.local.example` para `.env.local` e preencha o Client ID do Spotify e a chave do Gemini (gratuita, criada em aistudio.google.com/apikey).
3. No terminal, dentro desta pasta:

   ```
   npm install
   npm run dev
   ```

4. Abra **http://127.0.0.1:3000**. Use esse endereço, não `localhost`: o Spotify recusa `localhost` no login.
5. Clique em **Entrar com Spotify**, autorize e dê play em qualquer música.

Se mudar o `.env.local`, pare o `npm run dev` (Ctrl+C) e rode de novo.

## Como publicar no Vercel

1. Em [vercel.com](https://vercel.com), entre com o GitHub e importe este repositório.
2. Antes do primeiro deploy, cadastre as variáveis de ambiente:
   - `NEXT_PUBLIC_SPOTIFY_CLIENT_ID`: o mesmo do `.env.local`
   - `GEMINI_API_KEY`: a mesma do `.env.local`
   - `APP_PASSWORD`: uma senha longa, inventada por você. Sem ela, a tradução não funciona no Vercel.
3. No painel do Spotify, adicione o redirect `https://SEU-PROJETO.vercel.app/callback` e mantenha o de `127.0.0.1`.

Se mudar uma variável depois, faça um novo deploy. Em outra hospedagem, defina `APP_PASSWORD` também: sem ela, a tradução fica aberta a qualquer pessoa.

## Como salvar o progresso num banco (Supabase)

Sem banco, respostas e flashcards ficam só no navegador de cada endereço. Com ele, aparecem em todos os aparelhos.

1. No Vercel, abra o projeto, vá em **Storage**, crie um banco **Supabase** no plano Free e conecte ao projeto. As chaves são cadastradas sozinhas.
2. Clique em **Open in Supabase**, abra o **SQL Editor**, cole o conteúdo de `supabase/schema.sql` e clique em **Run**.
3. No Vercel, faça um novo deploy.

Para o app do PC usar o mesmo banco, copie `SUPABASE_URL` e `SUPABASE_SECRET_KEY` para o `.env.local`.

Todos que têm a senha usam o mesmo progresso. No plano gratuito, o Supabase pausa o banco depois de uma semana sem uso: reative no painel dele. Enquanto isso, o progresso continua salvo no navegador e sobe depois.

## O que cada arquivo faz

- `lib/spotify-auth.ts`: login com PKCE e renovação automática do token
- `lib/spotify-api.ts`: pergunta ao Spotify o que está tocando
- `app/page.tsx`: tela principal; consulta o Spotify a cada 3 segundos
- `app/now-playing-card.tsx`: capa, título e barra de progresso; calcula a posição da música entre uma consulta e outra
- `lib/lyrics-api.ts`: busca a letra na LRCLIB (gratuita, sem chave)
- `app/lyrics-panel.tsx`: carrega a letra da música atual
- `app/study-lyrics.tsx`: mostra a letra, a tradução e as palavras destacadas, acompanhando a música
- `app/player-controls.tsx`: botões de pausar, voltar e pular
- `app/word-panel.tsx`: painel lateral, com a pergunta, a tradução e o exemplo de cada palavra
- `app/swipe-deck.tsx`: cartão de arrastar, usado no painel e nos flashcards
- `app/highlighted.tsx`: texto com um trecho destacado
- `lib/study.ts`: tipos da tradução e destaque das palavras principais
- `lib/song-words.ts`: separa a letra em palavras
- `lib/knowledge.ts`: o que você respondeu sobre cada palavra
- `lib/local-store.ts`: guarda dados no navegador
- `supabase/schema.sql`: tabelas do banco
- `lib/db.ts`: acesso ao banco, só no servidor
- `lib/progress.ts`, `lib/progress-sync.ts` e `app/progress-sync.tsx`: mantêm o progresso igual em todos os aparelhos
- `app/api/progress/route.ts`: grava e devolve o progresso
- `lib/app-api.ts`: pedidos ao servidor, com a senha
- `lib/access.ts`: confere a senha do app
- `lib/translation-api.ts`: pede as traduções e guarda no navegador
- `app/password-form.tsx`: campo da senha
- `lib/ai.ts`: chamadas ao Gemini, com o resultado salvo em `.cache`, para não gastar a cota à toa
- `app/api/study/route.ts`: traduz a letra inteira
- `app/api/word/route.ts`: explica uma palavra
- `lib/flashcards.ts`: flashcards salvos no navegador e cálculo da próxima revisão
- `app/flashcards/page.tsx`: tela de revisão, com exportar e importar
- `app/callback/page.tsx`: recebe a volta do login do Spotify

## Problemas comuns

- **"INVALID_CLIENT: Invalid redirect URI"**: o redirect cadastrado no painel tem que ser exatamente `http://127.0.0.1:3000/callback`.
- **Erro 403**: entre com a mesma conta Premium que criou o app no painel.
- **Pede login de novo depois de uns meses**: é normal. O Spotify faz o login vencer a cada 6 meses.
