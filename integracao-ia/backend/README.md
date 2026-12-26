# Walace Bot — protótipo local de backend

Protótipo **não publicado no site**: FastAPI, `POST /api/fala`, `GET /health`, catálogo `conhecimento_walace.json` e chamada Gemini opcional via `httpx`. Poses compatíveis com o guia e frontend: `idle`, `happy`, `think`, `oops`, `wave`. Ações de resultado `acerto`, `erro`, `quiz_acerto` e `quiz_tentativa` são preservadas separadamente no contexto.

## Rodar e testar

```sh
python -m pip install -r requirements-test.txt
pytest -q
python main.py
```

O servidor liga somente em `127.0.0.1:8000`. Formato de entrada: `{"contexto":"Cumprimentos","acao":"practice","palavra":"Good morning","resposta_usuario":"Bom dia"}`. Extração de contexto é determinística: só rótulos e palavras do catálogo e ações permitidas seguem ao provedor. Resposta livre do aluno que não seja um item do catálogo é descartada. Nada do usuário é gravado.

A normalização de áudio replica o player JS: `lower().replace(/[^a-z0-9 ]/g,'').trim()`; espaços não são colapsados e acentos não são decompostos. Chaves com colisão ficam inelegíveis. O backend só retorna áudio se uma chave real do catálogo corresponder à frase em inglês após a mesma normalização.

Sem `GEMINI_API_KEY`, Gemini fica desativado e usa fallback local. Para uma execução futura controlada, a chave deve vir somente do ambiente no servidor; é enviada via header `x-goog-api-key`, nunca na query, app, arquivo ou log. Modelo padrão `gemini-2.5-flash`; timeout de chamada e fallback seguro em erro/schema inválido.

## Segurança e dependências

`requirements.txt` contém somente runtime; `requirements-test.txt` acrescenta pytest. Versões fixadas foram verificadas no ambiente deste protótipo (FastAPI 0.115.12, Starlette 0.46.2, Pydantic 2.13.4, httpx 0.28.1, Uvicorn 0.47.0, pytest 9.2.0). O servidor está preso ao loopback. Não exponha à rede nem trate como produção: falta autenticação, quota/rate limiting, políticas de conteúdo e revisão operacional. CORS não é autenticação. Dockerfile não foi buildado e nada foi implantado.
