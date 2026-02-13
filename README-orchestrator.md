# Kubernetes Store Orchestration - Assessment Round 1

## Architecture Overview
The platform consists of:
1.  **Dashboard (React)**: Web UI for users to manage stores.
2.  **Server (Node.js)**: Orchestrator that uses the Kubernetes API and Helm CLI to provision stores.
3.  **WooCommerce Helm Chart**: A reusable chart for deploying WordPress + MariaDB.

Each store is provisioned in its own **Kubernetes Namespace** for isolation.

## Local Setup (Kind/Minikube/k3d)

### 1. Prerequisites
- Kubernetes cluster (Kind/Minikube)
- Helm 3
- Ingress Controller (e.g., Nginx Ingress)
- `node` and `npm` (for local development)

### 2. Configure Local DNS
Add the following to your `/etc/hosts` file:
```text
127.0.0.1 orchestrator.local
127.0.0.1 store-1.store.local
127.0.0.1 store-2.store.local
```
*(Add more entries as you create more stores)*

### 3. Run the Platform
#### Local Development
1.  **Backend**:
    ```bash
    cd server
    npm install
    node src/index.js
    ```
2.  **Frontend**:
    ```bash
    cd dashboard-app
    npm install
    npm start
    ```

#### Deploy to Kubernetes via Helm
```bash
helm upgrade --install platform ./helm/store-platform --namespace store-system --create-namespace
```

## Production Deployment (k3s VPS)
To deploy to production, use the `values-prod.yaml` file with appropriate values for your domain and storage classes.
```bash
helm upgrade --install platform ./helm/store-platform \
  -f values-prod.yaml \
  --namespace store-system
```

## Features Implemented
### Core Orchestration
- [x] Node Dashboard (React)
- [x] Create WooCommerce Stores (WP + MariaDB)
- [x] Store Status Monitoring (Provisioning/Ready/Failed)
- [x] Automated Ingress & URL Generation
- [x] Persistence (PVCs for Database & WordPress)
- [x] Isolation (Namespace-per-store)
- [x] Safe Deletion (Cleanup of all resources)

### Production-Ready Upgrades
- [x] **Idempotent Provisioning**: Uses `helm upgrade --install` with wait/timeout; safe to retry.
- [x] **Async Queue**: Provisioning is handled via an internal task queue (Non-blocking API).
- [x] **Security Guardrails**: `ResourceQuota` and `LimitRange` enforced per store namespace.
- [x] **Network Isolation**: Deny-by-default NetworkPolicy; only Ingress->WP and WP->DB allowed.
- [x] **RBAC Least Privilege**: Provisioner runs with a scoped ServiceAccount/ClusterRole.
- [x] **Health Probes**: Robust Liveness/Readiness probes for WordPress and MariaDB.
- [x] **Abuse Prevention**: Max 10 stores limit and reduced PVC sizes.
- [x] **Observability**: Step-by-step logging of the provisioning lifecycle.

## Testing the End-to-End Flow
1. Open the dashboard at `http://localhost:3000`.
2. Enter "MyStore" and click "Create Store".
3. **Observation**: Notice the status is immediately "Provisioning" (Async Queue).
4. Check server logs to see step-by-step provisioning:
   ```bash
   # In server terminal
   Namespace mystore created
   Running: helm upgrade --install ...
   Wait for readiness...
   ```
5. Wait for the status to change to **Ready**.
6. Click the link to open the WooCommerce storefront.
7. **Security Test**: Verify that lateral movement is blocked (NetworkPolicies).
8. **Guardrail Test**: Try to manually deploy a huge pod in the store namespace; it will be blocked by `ResourceQuota`.
9. Delete the store from the dashboard and verify the namespace is gone in K8s.
