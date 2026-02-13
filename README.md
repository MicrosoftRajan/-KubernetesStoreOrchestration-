Here is a clean, submission-ready README.md. It is structured, human, and professional — without sounding checklist-driven or over-marketed.

You can copy this directly.

Kubernetes Store Orchestration – Round 1
Overview

This project implements a Kubernetes-native multi-tenant store provisioning platform.

Users can create, monitor, and delete fully functional WooCommerce stores through a dashboard. Each store is provisioned dynamically inside its own Kubernetes namespace, ensuring strong isolation, resource guardrails, and clean lifecycle management.

The system is designed to run locally (Kind / Minikube / k3d) and in production (k3s on VPS) using the same Helm charts with configuration-only changes.

Architecture

The platform consists of three main components:

1. Dashboard (React)

A web interface where users:

Create new stores

View store status (Provisioning / Ready / Failed)

Open store URLs

Delete stores

2. Orchestrator (Node.js)

The backend control plane responsible for:

Creating namespaces

Applying guardrails (ResourceQuota, LimitRange, NetworkPolicy)

Executing Helm provisioning

Tracking lifecycle state

Ensuring idempotency and safe retries

Provisioning is asynchronous and handled through an internal task queue so the API remains responsive.

3. WooCommerce Helm Chart

Each store deploys:

WordPress

MariaDB

PVC-backed persistent storage

Service

Ingress

Helm is used to provide:

Release tracking

Safe upgrades

Automatic rollback (--atomic)

Idempotent upgrade --install behavior

Store Lifecycle

When a user creates a store:

The dashboard sends a request to the backend.

The backend enqueues a provisioning task.

A worker executes:

helm upgrade --install <store-name> ...


Helm waits for workloads to become ready.

On success, status becomes Ready.

On failure, Helm automatically rolls back.

The dashboard polls and reflects real-time status.

Each store runs in its own namespace. Deleting a store removes the entire namespace, guaranteeing full cleanup.

Key Design Decisions
Namespace-per-Store Isolation

Each store is deployed into its own namespace to:

Limit blast radius

Simplify teardown

Enable per-store quotas and policies

Idempotent Provisioning

Provisioning uses:

helm upgrade --install --wait --atomic


This ensures:

Safe retries

Automatic rollback on failure

No dangling partial resources

Resource Guardrails

Each namespace enforces:

ResourceQuota

CPU and memory limits

PVC limits

LimitRange

Default resource requests and limits

This prevents runaway resource usage.

Network Isolation

A deny-by-default NetworkPolicy is applied:

Only Ingress → WordPress traffic allowed

Only WordPress → MariaDB allowed

No lateral movement between store namespaces

RBAC

The provisioner runs with scoped permissions. It does not use cluster-admin.

Local Setup
Prerequisites

Kubernetes cluster (Kind / Minikube / k3d)

Helm 3

Ingress controller (NGINX or Traefik)

Node.js and npm

Configure Local DNS

Add entries to /etc/hosts:

127.0.0.1 orchestrator.local
127.0.0.1 store-1.store.local


Add additional entries as needed.

Run Backend
cd server
npm install
node src/index.js

Run Frontend
cd dashboard-app
npm install
npm start

Deploy Platform to Kubernetes
helm upgrade --install platform ./helm/store-platform \
  --namespace store-system \
  --create-namespace

Production Deployment (k3s on VPS)

The same chart is used for production with different values:

helm upgrade --install platform ./helm/store-platform \
  -f values-prod.yaml \
  --namespace store-system


Differences between environments are handled via values files (domain names, storage classes, TLS, resource limits).

No template changes are required.

End-to-End Verification

Open the dashboard.

Create a new store.

Observe status transition from Provisioning to Ready.

Open the store URL.

Complete WordPress setup.

Install WooCommerce.

Add a product.

Complete checkout.

Confirm the order appears in the admin panel.

Delete the store and verify the namespace is removed.

Reliability and Failure Handling

Helm --atomic prevents partial deployments.

Namespace-level quotas prevent resource exhaustion.

Provisioning is safe to retry.

Cleanup is guaranteed via namespace deletion.

Scaling Considerations

The dashboard and API are stateless and horizontally scalable.

Provisioning throughput can be scaled by adding workers.

Each store is independently isolated.

Helm supports upgrade and rollback semantics.

Summary

This project demonstrates a Kubernetes-native, multi-tenant store provisioning control plane with:

Namespace isolation

Guardrails and resource enforcement

Idempotent Helm-based provisioning

Atomic rollback support

Secure network boundaries

Clean lifecycle management

Local-to-production portability

The design focuses on reliability, isolation, and operational correctness rather than simple deployment scripting.
