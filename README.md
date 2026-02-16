# Kubernetes Release & Observability Lab

This lab simulates a real SRE scenario:
- A simple API deployed on Kubernetes
- Two versions of the app (v1 = good, v2 = bad)
- Prometheus + Grafana for metrics and dashboards
- Rollout and rollback using Kubernetes Deployments

## Architecture

- **App:** Node.js/Express API
  - Exposes `/`, `/work?ms=<delay>`, `/error`, `/metrics`
  - Instrumented with Prometheus metrics:
    - `http_requests_total{method, route, status}`
    - `http_request_duration_seconds{method, route, status}` (histogram)
- **Container:** Docker image (`sre-lab-api:v1`, `sre-lab-api:v2`)
- **Kubernetes:**
  - Namespace: `sre-lab`
  - `Deployment/sre-lab-api` (2 replicas)
  - `Service/sre-lab-api` (ClusterIP)
- **Observability:**
  - **Prometheus** & **Grafana** via `kube-prometheus-stack` Helm chart in namespace `observability`
  - `ServiceMonitor` configured to scrape `sre-lab-api` `/metrics` endpoint
  - Grafana dashboards for:
    - Request rate (RPS)
    - 5xx error rate (%)
    - p95 latency

## Release Flow

### v1 – Baseline

1. Deploy v1:

   ```bash
   # image already built as sre-lab-api:v1
   kubectl apply -f k8s/base/namespace.yaml
   kubectl apply -f k8s/base/deployment.yaml
   kubectl apply -f k8s/base/service.yaml
Set env:

kubectl -n sre-lab set env deployment/sre-lab-api APP_VERSION=v1 BASE_LATENCY_MS=0 --overwrite


Generate load and observe:

Low latency

~0% 5xx error rate

v2 – Introduce a Regression

Build and deploy v2:

docker build -t sre-lab-api:v2 ./app

kubectl -n sre-lab set image deployment/sre-lab-api api=sre-lab-api:v2
kubectl -n sre-lab set env deployment/sre-lab-api APP_VERSION=v2 BASE_LATENCY_MS=250 --overwrite
kubectl -n sre-lab rollout status deployment/sre-lab-api


Generate load:

while true; do
  curl -s "http://localhost:8080/work?ms=500" > /dev/null
  curl -s "http://localhost:8080/error" > /dev/null
  sleep 0.2
done


Observe in Grafana:

Increased p95 latency

Increased 5xx error rate

Rollback to v1

Rollback:

kubectl -n sre-lab set image deployment/sre-lab-api api=sre-lab-api:v1
kubectl -n sre-lab set env deployment/sre-lab-api APP_VERSION=v1 BASE_LATENCY_MS=0 --overwrite
kubectl -n sre-lab rollout status deployment/sre-lab-api


Confirm:

Pods show Image: sre-lab-api:v1

APP_VERSION=v1, BASE_LATENCY_MS=0

Latency and 5xx return to baseline in Grafana

What This Demonstrates

Kubernetes Deployment rollouts and controlled rollbacks

Instrumentation of an app with Prometheus metrics

Building Grafana dashboards for:

Request rate, error rate, latency

Using observability to detect a bad release and safely restore a known-good version