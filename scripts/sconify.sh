#!/bin/bash
# =============================================================================
# THE UNSHAKABLE HAND - TEE Sconification Script
# Based on official iExec documentation:
# https://github.com/iExecBlockchainComputing/documentation/blob/main/src/guides/build-iapp/advanced/build-your-first-sgx-iapp.md
# =============================================================================

set -e

# -----------------------------------------------------------------------------
# Configuration: Update these values for your project
# -----------------------------------------------------------------------------
DOCKER_USER="subhank01"
PROJECT_NAME="theunshakablehand"
VERSION="0.1.0"

# Image names
IMG_FROM="${DOCKER_USER}/${PROJECT_NAME}:${VERSION}"
IMG_TO="${DOCKER_USER}/${PROJECT_NAME}:tee-scone-${VERSION}"

# SCONE sconifier image (from official iExec docs)
SCONIFY_IMAGE="registry.scontain.com/scone-production/iexec-sconify-image:5.9.1-v16"

# -----------------------------------------------------------------------------
# Step 1: Generate Enclave Signing Key (if not exists)
# -----------------------------------------------------------------------------
if [ ! -f enclave-key.pem ]; then
    echo "📝 Generating Enclave Signing Key..."
    openssl genrsa -3 -out enclave-key.pem 3072
    echo "✅ Created enclave-key.pem"
else
    echo "✅ Using existing enclave-key.pem"
fi

# -----------------------------------------------------------------------------
# Step 2: Build the standard Docker image (if not exists)
# -----------------------------------------------------------------------------
echo ""
echo "🔨 Building standard Docker image: ${IMG_FROM}"
docker build -t ${IMG_FROM} .
echo "✅ Built ${IMG_FROM}"

# -----------------------------------------------------------------------------
# Step 3: Run the SCONE Sconifier
# -----------------------------------------------------------------------------
echo ""
echo "🔐 Sconifying ${IMG_FROM} -> ${IMG_TO}..."
echo "   This may take a few minutes..."

docker run -it --rm \
    -v $PWD/enclave-key.pem:/sig/enclave-key.pem \
    -v /var/run/docker.sock:/var/run/docker.sock \
    ${SCONIFY_IMAGE} \
    sconify_iexec \
    --from=${IMG_FROM} \
    --to=${IMG_TO} \
    --binary-fs \
    --fs-dir=/app \
    --fs-dir=/app/src \
    --host-path=/etc/hosts \
    --host-path=/etc/resolv.conf \
    --binary=/usr/local/bin/python3 \
    --heap=1G \
    --dlopen=1 \
    --verbose \
    && echo -e "\n------------------\n" \
    && echo "✅ Successfully built TEE docker image => ${IMG_TO}" \
    && FINGERPRINT=$(docker run --rm -e SCONE_HASH=1 ${IMG_TO}) \
    && echo "🔑 Application mrenclave.fingerprint: ${FINGERPRINT}"

# -----------------------------------------------------------------------------
# Step 4: Push to Docker Hub
# -----------------------------------------------------------------------------
echo ""
echo "📤 Pushing TEE image to Docker Hub..."
docker push ${IMG_TO}

echo ""
echo "=============================================="
echo "✅ SCONIFICATION COMPLETE!"
echo "=============================================="
echo "TEE Image:    ${IMG_TO}"
echo "Fingerprint:  ${FINGERPRINT:-'Run with SCONE_HASH=1 to get fingerprint'}"
echo ""
echo "Next steps:"
echo "  1. Update iexec.json with the fingerprint"
echo "  2. Deploy with: iexec app deploy"
echo "=============================================="