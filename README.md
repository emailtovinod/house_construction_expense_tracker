# Kubernetes Node Sizing Calculator — Phase 2
### vSphere / VCF Private Cloud · 6 Independent Node Pools · Control Plane Sizing

A production-grade, containerised two-tier web application for accurately sizing Kubernetes worker node pools and control plane on VMware vSphere and VCF private cloud infrastructure. Built for Cloud Native Architects and Platform Engineers who need to present defensible, industry-standard capacity plans to enterprise clients and CTOs.

---

## What's New in Phase 2

| Feature | Details |
|---------|---------|
| **6 independent node pools** | system · general · cpu-intensive · memory-intensive · io-intensive · batch — each fully configurable |
| **Pool enable/disable toggle** | Toggle any pool on/off; disabled pools are excluded from cluster totals |
| **Per-pool taint & scheduling** | Each pool shows its Kubernetes taint, scale type, and CPU:RAM ratio |
| **Control plane section** | Replica selector (1/3/5) · per-node vCPU/RAM · etcd disk · auto-suggestion based on worker count |
| **Live header stats** | Total nodes, vCPU, GiB, and pods visible at all times in the header |
| **Cluster-wide aggregation** | Summary panel aggregates all pools + control plane into grand totals |
| **Pool breakdown table** | Summary panel shows node/vCPU/GiB per pool at a glance |
| **4-page PDF report** | Title + grand totals · per-pool config tables · capacity analysis · recommendations + label selectors |
| **Cross-pool recommendations** | Auto-generated warnings aggregated across all enabled pools |

---

## Architecture

```
┌─────────────────────────────────────────────────────────────────────┐
│                        Docker Network: sizing-net                   │
│                                                                     │
│   ┌──────────────────────────┐      ┌──────────────────────────┐   │
│   │   Frontend Container     │      │   Backend Container       │   │
│   │   nginx:1.25-alpine      │      │   node:20-alpine          │   │
│   │   Port 80 → host:3000    │      │   Port 3001               │   │
│   │                          │      │                           │   │
│   │  React 18 + Vite 5       │─────▶│  Express.js API           │   │
│   │  6-pool calculator UI    │ /api │  POST /api/report/pdf     │   │
│   │  nginx proxy /api/*      │      │  4-page PDFKit report     │   │
│   └──────────────────────────┘      └──────────────────────────┘   │
└─────────────────────────────────────────────────────────────────────┘
         ▼ Browser: http://localhost:3000
```

**Tier 1 — Frontend** (`frontend/`)
React 18 + Vite · All calculation logic runs client-side · nginx serves the built bundle and proxies `/api/*` to backend

**Tier 2 — Backend** (`backend/`)
Node.js 20 + Express · Single endpoint `POST /api/report/pdf` · PDFKit generates 4-page professional PDF report

---

## Quick Start

### Prerequisites
- Docker Engine 24+
- Docker Compose v2

```bash
# 1. Clone or extract the project
cd k8s-node-sizing-calculator

# 2. Build and start both containers
docker compose up --build

# 3. Open in browser
open http://localhost:3000
```

Detached mode:
```bash
docker compose up --build -d
docker compose logs -f        # tail logs
docker compose down           # stop and remove containers
```

---

## Local Development (No Docker)

```bash
# Terminal 1 — Backend
cd backend
npm install
npm run dev          # nodemon on http://localhost:3001

# Terminal 2 — Frontend
cd frontend
npm install
npm run dev          # Vite on http://localhost:3000 (proxies /api to :3001)
```

---

## Project Structure

```
k8s-node-sizing-calculator/
│
├── docker-compose.yml
├── README.md
│
├── frontend/
│   ├── Dockerfile                      # Multi-stage: node build → nginx:alpine
│   ├── nginx.conf                      # SPA config + /api proxy
│   ├── package.json
│   ├── vite.config.js
│   ├── index.html
│   └── src/
│       ├── main.jsx
│       ├── App.jsx                     # Root: header + pool tabs + control plane + summary
│       ├── index.css                   # Full stylesheet (Phase 1 + Phase 2)
│       ├── hooks/
│       │   └── useCalculator.js        # Multi-pool state + control plane + cluster aggregation
│       ├── utils/
│       │   └── calculations.js        # GKE formulas · pool defaults · aggregation · recommendations
│       └── components/
│           ├── Field.jsx               # Field · ToggleField · SubSection · SectionCard · Tooltip
│           ├── PoolTabs.jsx            # 6-pool horizontal tab switcher with live stats
│           ├── PoolConfig.jsx          # Full per-pool config: pod · node · reservations · HA
│           ├── ControlPlane.jsx        # Replica selector · etcd sizing · auto-suggestion
│           └── SummaryPanel.jsx        # Sticky panel: cluster totals · pool table · cap bars
│
└── backend/
    ├── Dockerfile
    ├── package.json
    └── src/
        ├── server.js
        └── services/
            └── pdfGenerator.js         # 4-page PDF: title · config tables · analysis · recs
```

---

## The 6 Node Pools

| Pool | CPU:RAM | Taint | Scale | Default VM | Use case |
|------|---------|-------|-------|------------|----------|
| **system-pool** | 1:4 | `CriticalAddonsOnly=true:NoSchedule` | Fixed (3) | 4vCPU/16GB | CNI, CSI, monitoring DaemonSets |
| **general-pool** | 1:4 | None (default landing zone) | Auto | 8vCPU/32GB | REST APIs, microservices, web |
| **cpu-intensive-pool** | 1:2 | `workload-type=cpu-intensive:NoSchedule` | Auto | 32vCPU/64GB | ML inference, encoding, crypto |
| **memory-intensive-pool** | 1:8 | `workload-type=memory-intensive:NoSchedule` | Auto | 16vCPU/128GB | JVM, Spark, in-memory caches |
| **io-intensive-pool** | 1:4+NVMe | `workload-type=io-intensive:NoSchedule` | Manual | 8vCPU/32GB | Databases, Kafka, Elasticsearch |
| **batch-pool** | 1:4 | `workload-type=batch:NoSchedule` | Auto (0→N) | 8vCPU/32GB | ETL, CI runners, cron jobs |

---

## Control Plane Sizing Reference

| Worker nodes | Replicas | vCPU/node | RAM/node | etcd disk |
|-------------|---------|----------|---------|----------|
| < 5 | 1 (dev/test) | 2 | 8 GiB | 50 GiB |
| < 100 | 3 | 2 | 8 GiB | 100 GiB SSD |
| < 500 | 3 | 4 | 16 GiB | 200 GiB SSD |
| 500+ | 5 | 8 | 32 GiB | 500 GiB SSD |

Replicas must be **odd** (1, 3, or 5) for etcd quorum. The calculator auto-suggests the correct size based on current total worker node count and provides a one-click "Apply suggestion" button.

---

## Core Calculation Engine

```
allocatable_cpu  = node_vcpu×1000 − kube_cpu − sys_cpu − (ds_count × ds_avg_cpu)
allocatable_mem  = node_ram_mib  − kube_mem  − sys_mem  − evict_mem − (ds_count × ds_avg_mem)

pods_by_cpu      = floor(allocatable_cpu  / pod_cpu_request)
pods_by_mem      = floor(allocatable_mem  / pod_mem_request)
pods_per_node    = min(pods_by_cpu, pods_by_mem, max_pods_per_node)

base_nodes       = ceil(total_pods / pods_per_node)
ha_nodes         = base_nodes × (1 + failure_tolerance%) × (1 + surge%)
final_nodes      = max(ceil(ha_nodes / az_count) × az_count, min_nodes)

cluster_total    = Σ final_nodes (all enabled pools) + cp_replicas
```

**kube-reserved memory** uses the GKE tiered formula:
- 25% of first 4 GiB
- 20% of next 4 GiB (4–8 GiB)
- 10% of next 8 GiB (8–16 GiB)
- 6% of next 112 GiB (16–128 GiB)
- 2% above 128 GiB

**kube-reserved CPU**: 6% of first vCPU core + 1% per additional core

---

## PDF Report — 4 Pages

| Page | Content |
|------|---------|
| 1 | Title · cluster metadata · grand total KPIs (6 metrics) · pool summary table · control plane summary |
| 2 | Per-pool detailed configuration tables (all 6 pools, 28 parameters each) |
| 3 | Resource utilisation per pool · DaemonSet overhead inventory · node count derivation per pool |
| 4 | Sizing recommendations (cross-pool) · node pool label selector and scheduling reference table |

---

## API Reference

### `GET /api/health`
```json
{ "status": "ok", "service": "k8s-sizing-backend-phase2", "timestamp": "..." }
```

### `POST /api/report/pdf`
**Request body:**
```json
{
  "state": {
    "clusterMeta": { "clusterName": "prod-vsphere-k8s-01", "environment": "Production", "architect": "..." },
    "pools": {
      "system":          { "enabled": true, "totalPods": 0, "nodeVCPU": 4, "nodeRamGiB": 16, ... },
      "general":         { "enabled": true, "totalPods": 20, "nodeVCPU": 8, "nodeRamGiB": 32, ... },
      "cpuIntensive":    { "enabled": true, ... },
      "memoryIntensive": { "enabled": true, ... },
      "ioIntensive":     { "enabled": true, ... },
      "batch":           { "enabled": true, ... }
    },
    "cp": { "replicas": 3, "vcpu": 4, "ramGiB": 16, "etcdDiskGiB": 200, "etcdSeparate": true, "rootDiskGiB": 100 }
  },
  "results": {
    "poolResults": { "system": {...}, "general": {...}, ... },
    "clusterAgg":  { "grandTotalNodes": 21, "grandTotalVCPU": 196, "grandTotalMemGiB": 688, ... }
  }
}
```
**Response:** `application/pdf` binary stream.

---

## Container Images

| Service | Base | Approx compressed size |
|---------|------|----------------------|
| Frontend | `nginx:1.25-alpine` | ~25 MB |
| Backend | `node:20-alpine` + dumb-init | ~80 MB |

No headless browser — PDFKit is pure JavaScript.

---

## Environment Variables

| Variable | Default | Service | Description |
|----------|---------|---------|-------------|
| `PORT` | `3001` | Backend | HTTP port |
| `NODE_ENV` | `production` | Backend | Node environment |

---

## Phase Roadmap

| Phase | Status | Scope |
|-------|--------|-------|
| Phase 1 | ✅ Complete | Core calculator · GKE reservations · PDF · Docker |
| Phase 2 | ✅ Complete | 6 node pool tabs · control plane sizing · 4-page PDF |
| Phase 3 | Planned | JSON/CSV export · pod CIDR validation · vSphere DRS policy guidance · cluster comparison mode |

---

## Built With

- [React 18](https://react.dev/) + [Vite 5](https://vitejs.dev/)
- [Express.js 4](https://expressjs.com/)
- [PDFKit 0.14](https://pdfkit.org/)
- [nginx 1.25 Alpine](https://hub.docker.com/_/nginx)
- [Node.js 20 Alpine](https://hub.docker.com/_/node)
- [Docker Compose v2](https://docs.docker.com/compose/)

---

## License

MIT
