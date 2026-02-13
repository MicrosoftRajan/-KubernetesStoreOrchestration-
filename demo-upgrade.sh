#!/bin/bash
# Demo script for Helm Upgrade/Rollback story

STORE_NAME="demo-store"
NAMESPACE="demo-store"

echo "1. Provisioning store: $STORE_NAME"
curl -X POST http://localhost:3001/api/stores -H "Content-Type: application/json" -d "{\"name\": \"$STORE_NAME\"}"
echo -e "\nWaiting for store to be ready..."

# Wait loop
while true; do
  STATUS=$(curl -s http://localhost:3001/api/stores | grep -o "\"id\":\"$NAMESPACE\",\"status\":\"[^\"]*\"" | cut -d'"' -f8)
  echo "Current status: $STATUS"
  if [ "$STATUS" == "Ready" ]; then
    break
  fi
  sleep 10
done

echo "2. Upgrading WordPress version for $STORE_NAME"
helm upgrade $NAMESPACE ./helm/store-platform/charts/woocommerce --namespace $NAMESPACE --set image.tag=6.5
echo "Upgrade triggered. Helm history:"
helm history $NAMESPACE --namespace $NAMESPACE

echo "3. Rolling back to previous version"
helm rollback $NAMESPACE 1 --namespace $NAMESPACE
echo "Rollback triggered. Helm history:"
helm history $NAMESPACE --namespace $NAMESPACE
