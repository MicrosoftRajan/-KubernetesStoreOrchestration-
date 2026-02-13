const express = require('express');
const cors = require('cors');
const bodyParser = require('body-parser');
const k8s = require('@kubernetes/client-node');
const { exec } = require('child_process');
const util = require('util');
const execPromise = util.promisify(exec);

const app = express();
app.use(cors());
app.use(bodyParser.json());

const kc = new k8s.KubeConfig();
kc.loadFromDefault();
const k8sApi = kc.makeApiClient(k8s.CoreV1Api);
const k8sAppsApi = kc.makeApiClient(k8s.AppsV1Api);
const k8sCustomApi = kc.makeApiClient(k8s.CustomObjectsApi);

const CHART_PATH = '../helm/store-platform/charts/woocommerce';

// Simple in-memory queue for provisioning
const provisioningQueue = [];
let isProcessing = false;

async function processQueue() {
    if (isProcessing || provisioningQueue.length === 0) return;
    isProcessing = true;
    
    const task = provisioningQueue.shift();
    console.log(`Processing task: ${task.type} for ${task.namespace}`);
    
    try {
        if (task.type === 'install') {
            await installStore(task.namespace, task.name);
        } else if (task.type === 'uninstall') {
            await uninstallStore(task.namespace);
        }
    } catch (err) {
        console.error(`Error processing task ${task.type} for ${task.namespace}:`, err);
    } finally {
        isProcessing = false;
        processQueue();
    }
}

async function installStore(namespace, name) {
    try {
        // 1. Create Namespace (idempotent)
        try {
            await k8sApi.createNamespace({
                body: {
                    metadata: {
                        name: namespace,
                        labels: { 'managed-by': 'store-platform' }
                    }
                }
            });
            console.log(`Namespace ${namespace} created`);
        } catch (e) {
            if (e.response && e.response.statusCode === 409) {
                console.log(`Namespace ${namespace} already exists`);
            } else {
                throw e;
            }
        }

        // 2. Install Helm Chart (idempotent with upgrade --install)
        // If the previous installation failed, we might want to cleanup first or use --force
        // For now, we use --wait and --timeout to ensure it either succeeds or fails clearly
        const helmCmd = `helm upgrade --install ${namespace} ${CHART_PATH} --namespace ${namespace} --set ingress.host=${namespace}.store.local --wait --timeout 5m --atomic`;
        console.log(`Running: ${helmCmd}`);
        const { stdout, stderr } = await execPromise(helmCmd);
        console.log(`Helm stdout: ${stdout}`);
        if (stderr) console.error(`Helm stderr: ${stderr}`);
        
    } catch (err) {
        console.error(`Failed to install store ${namespace}:`, err);
        throw err;
    }
}

async function uninstallStore(namespace) {
    try {
        // 1. Uninstall Helm release
        try {
            await execPromise(`helm uninstall ${namespace} --namespace ${namespace}`);
            console.log(`Helm release ${namespace} uninstalled`);
        } catch (e) {
            console.error(`Helm uninstall error: ${e.message}`);
        }
        
        // 2. Delete Namespace
        try {
            await k8sApi.deleteNamespace({ name: namespace });
            console.log(`Namespace ${namespace} deletion triggered`);
        } catch (e) {
            console.error(`Namespace delete error: ${e.message}`);
        }
    } catch (err) {
        console.error(`Failed to uninstall store ${namespace}:`, err);
        throw err;
    }
}

// Helper to get store status
async function getStoreStatus(namespace) {
    try {
        const res = await k8sAppsApi.listNamespacedDeployment({ namespace });
        const deploymentList = res.body || res;
        
        if (!deploymentList || !deploymentList.items) return 'Failed';
        
        const deployments = deploymentList.items;
        if (deployments.length === 0) {
            // Check if namespace exists, if it does but no deployments, it's provisioning
            return 'Provisioning';
        }
        
        const allReady = deployments.every(d => {
            const status = d.status || {};
            return (status.readyReplicas || 0) === status.replicas && status.replicas > 0;
        });
        return allReady ? 'Ready' : 'Provisioning';
    } catch (e) {
        return 'Failed';
    }
}

// List stores
app.get('/api/stores', async (req, res) => {
    try {
        const response = await k8sApi.listNamespace();
        // The Kubernetes client-node in recent versions might return the object directly
        // or wrapped in a 'body' property depending on the specific method or configuration.
        // Based on the logs, 'response' is the V1NamespaceList object itself.
        const namespaceList = response.body || response;
        
        if (!namespaceList || !namespaceList.items) {
            console.error('Unexpected K8s API response structure:', response);
            return res.status(500).json({ error: 'Failed to retrieve namespaces from Kubernetes' });
        }

        const storeNamespaces = namespaceList.items.filter(ns => ns.metadata.labels && ns.metadata.labels['managed-by'] === 'store-platform');
        
        const stores = await Promise.all(storeNamespaces.map(async (ns) => {
            const name = ns.metadata.name;
            const status = await getStoreStatus(name);
            return {
                id: name,
                name: name,
                status: status,
                url: `http://${name}.store.local`, // Simplified for now
                createdAt: ns.metadata.creationTimestamp
            };
        }));
        
        res.json(stores);
    } catch (err) {
        console.error('Error in GET /api/stores:', err);
        res.status(500).json({ error: err.message });
    }
});

// Create store
app.post('/api/stores', async (req, res) => {
    const { name, engine } = req.body; // engine: 'woocommerce' or 'medusa'
    if (!name || !engine) return res.status(400).json({ error: 'Missing name or engine' });
    
    const namespace = name.toLowerCase().replace(/[^a-z0-9]/g, '-');
    
    try {
        // Abuse Prevention: Max stores per user (simplified: total stores in platform)
        const response = await k8sApi.listNamespace();
        const namespaceList = response.body || response;
        const currentStores = namespaceList.items.filter(ns => ns.metadata.labels && ns.metadata.labels['managed-by'] === 'store-platform');
        
        if (currentStores.length >= 10) {
            return res.status(403).json({ error: 'Maximum store limit reached (10 stores)' });
        }
        
        // Add to queue
        provisioningQueue.push({ type: 'install', namespace, name });
        processQueue();
        
        res.status(202).json({ message: 'Provisioning queued', id: namespace });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Delete store
app.delete('/api/stores/:id', async (req, res) => {
    const namespace = req.params.id;
    
    // Add to queue
    provisioningQueue.push({ type: 'uninstall', namespace });
    processQueue();
    
    res.json({ message: 'Deletion queued', id: namespace });
});

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
});
