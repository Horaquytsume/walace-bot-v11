FROM python:3.12-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY main.py conhecimento_walace.json ./
# Loopback por padrão. Ajuste somente após configurar autenticação/rede segura.
ENV PORT=8000
EXPOSE 8000
CMD ["python", "main.py"]
