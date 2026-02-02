#!/bin/bash

# 1. Define Images
# Input: Your standard image (pushed to your hub)
IMG_FROM=subhankar01/unshakable-hand:v1.4.0
# Output: The target TEE image name
IMG_TO=subhankar01/unshakable-hand:tee-v1.4.0

# 2. Generate Signing Key (if not exists)
if [ ! -f enclave-key.pem ]; then
    echo "Generating Enclave Signing Key..."
    openssl genrsa -3 -out enclave-key.pem 3072
fi

# 3. Pull SCONE Image (Requires 'docker login registry.scontain.com')
echo "Pulling SCONE image..."
docker pull registry.scontain.com/scone-production/iexec-sconify-image:5.9.1-v16

# 4. Run Sconifier
echo "Sconifying ${IMG_FROM} -> ${IMG_TO}..."
docker run -it --rm \
  -v "$PWD/enclave-key.pem:/sig/enclave-key.pem" \
  -v /var/run/docker.sock:/var/run/docker.sock \
  registry.scontain.com/scone-production/iexec-sconify-image:5.9.1-v16 \
  sconify_iexec \
  --name=unshakable-hand \
  --from=${IMG_FROM} \
  --to=${IMG_TO} \
  --binary-fs \
  --fs-dir=/app \
  --host-path=/etc/hosts \
  --host-path=/etc/resolv.conf \
  --binary=/usr/local/bin/python3 \
  --heap=1G \
  --dlopen=2 \
  --no-color \
  --verbose \
  --command="python3 /app/logic/agent.py"

echo "Done! You can now push the TEE image:"
echo "docker push ${IMG_TO}"