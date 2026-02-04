FROM python:3.13.3-alpine3.21

WORKDIR /app

# Install dependencies
COPY src/requirements.txt ./requirements.txt
RUN pip install --no-cache-dir -r requirements.txt

# Copy application code
COPY src/ ./src/

# Set entrypoint for TEE execution
ENTRYPOINT ["python3", "/app/src/app.py"]
