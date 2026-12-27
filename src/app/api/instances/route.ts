import { NextRequest } from "next/server";
import ec2Instances from "@/data/ec2-instances.json";
import { jsonOk } from "@/lib/domain-helpers";

const RDS_INSTANCES = [
  { instance_type: "db.t4g.medium", family: "General Purpose", vCPU: 2, memory: 4, network_performance: "Up to 5 Gigabit", ondemand_us_east_1: "0.0650", reserved_1yr: "0.0420", engine: "PostgreSQL / MySQL" },
  { instance_type: "db.m6i.large", family: "General Purpose", vCPU: 2, memory: 8, network_performance: "Up to 12.5 Gigabit", ondemand_us_east_1: "0.1710", reserved_1yr: "0.1120", engine: "PostgreSQL / MySQL" },
  { instance_type: "db.m6i.2xlarge", family: "General Purpose", vCPU: 8, memory: 32, network_performance: "Up to 12.5 Gigabit", ondemand_us_east_1: "0.6840", reserved_1yr: "0.4480", engine: "PostgreSQL / MySQL" },
  { instance_type: "db.r6i.xlarge", family: "Memory Optimized", vCPU: 4, memory: 32, network_performance: "Up to 12.5 Gigabit", ondemand_us_east_1: "0.4800", reserved_1yr: "0.3140", engine: "PostgreSQL / MySQL" },
  { instance_type: "db.r6i.4xlarge", family: "Memory Optimized", vCPU: 16, memory: 128, network_performance: "Up to 12.5 Gigabit", ondemand_us_east_1: "1.9200", reserved_1yr: "1.2580", engine: "PostgreSQL / MySQL" },
  { instance_type: "db.r7g.2xlarge", family: "Memory Optimized (Graviton3)", vCPU: 8, memory: 64, network_performance: "Up to 12.5 Gigabit", ondemand_us_east_1: "0.8640", reserved_1yr: "0.5660", engine: "Aurora / PostgreSQL" },
];

const CACHE_INSTANCES = [
  { instance_type: "cache.t4g.micro", family: "Burstable", vCPU: 2, memory: 0.5, network_performance: "Up to 5 Gigabit", ondemand_us_east_1: "0.0160", reserved_1yr: "0.0110" },
  { instance_type: "cache.r6g.large", family: "Memory Optimized", vCPU: 2, memory: 13.07, network_performance: "Up to 10 Gigabit", ondemand_us_east_1: "0.2140", reserved_1yr: "0.1450" },
  { instance_type: "cache.r7g.xlarge", family: "Memory Optimized", vCPU: 4, memory: 26.32, network_performance: "Up to 12.5 Gigabit", ondemand_us_east_1: "0.4320", reserved_1yr: "0.2910" },
];

const AZURE_VMS = [
  { instance_type: "Standard_B2s", family: "Burstable", vCPU: 2, memory: 4, network_performance: "Moderate", ondemand_us_east_1: "0.0416", reserved_1yr: "0.0245", region: "eastus" },
  { instance_type: "Standard_D4s_v5", family: "General Purpose", vCPU: 4, memory: 16, network_performance: "12.5 Gbps", ondemand_us_east_1: "0.1920", reserved_1yr: "0.1130", region: "eastus" },
  { instance_type: "Standard_E8s_v5", family: "Memory Optimized", vCPU: 8, memory: 64, network_performance: "12.5 Gbps", ondemand_us_east_1: "0.5040", reserved_1yr: "0.2970", region: "eastus" },
  { instance_type: "Standard_NC24ads_A100_v4", family: "GPU (A100 80GB)", vCPU: 24, memory: 220, network_performance: "80 Gbps", ondemand_us_east_1: "3.6730", reserved_1yr: "2.3900", region: "eastus" },
];

const GCP_VMS = [
  { instance_type: "e2-standard-4", family: "General Purpose", vCPU: 4, memory: 16, network_performance: "Up to 8 Gbps", ondemand_us_east_1: "0.1340", reserved_1yr: "0.0844", region: "us-central1" },
  { instance_type: "n2-standard-8", family: "General Purpose", vCPU: 8, memory: 32, network_performance: "Up to 16 Gbps", ondemand_us_east_1: "0.3885", reserved_1yr: "0.2447", region: "us-central1" },
  { instance_type: "c3-highcpu-16", family: "Compute Optimized", vCPU: 16, memory: 32, network_performance: "Up to 32 Gbps", ondemand_us_east_1: "0.6844", reserved_1yr: "0.4312", region: "us-central1" },
  { instance_type: "a2-highgpu-1g", family: "Accelerator (1x A100)", vCPU: 12, memory: 85, network_performance: "24 Gbps", ondemand_us_east_1: "3.6733", reserved_1yr: "2.3142", region: "us-central1" },
];

export async function GET(req: NextRequest) {
  const url = new URL(req.url);
  const service = url.searchParams.get("service") || "ec2";
  const q = (url.searchParams.get("q") || "").toLowerCase();
  const region = url.searchParams.get("region") || "us-east-1";
  const os = (url.searchParams.get("os") || "linux") as "linux" | "mswin";
  const minVcpu = Number(url.searchParams.get("min_vcpu") || 0);
  const minMem = Number(url.searchParams.get("min_memory") || 0);
  const family = url.searchParams.get("family") || "all";

  if (service === "rds") {
    return jsonOk({
      service: "rds",
      instances: RDS_INSTANCES.filter((i) => !q || i.instance_type.toLowerCase().includes(q)),
    });
  }
  if (service === "cache") {
    return jsonOk({
      service: "cache",
      instances: CACHE_INSTANCES.filter((i) => !q || i.instance_type.toLowerCase().includes(q)),
    });
  }
  if (service === "azure") {
    return jsonOk({
      service: "azure",
      instances: AZURE_VMS.filter((i) => !q || i.instance_type.toLowerCase().includes(q)),
    });
  }
  if (service === "gcp") {
    return jsonOk({
      service: "gcp",
      instances: GCP_VMS.filter((i) => !q || i.instance_type.toLowerCase().includes(q)),
    });
  }

  const typed = ec2Instances as Array<{
    instance_type: string;
    family: string;
    generation: string;
    vCPU: number;
    memory: number;
    ECU: string | number;
    arch: string[];
    network_performance: string;
    physical_processor: string;
    clock_speed_ghz: string | null;
    ebs_max_bandwidth: number | null;
    GPU: number;
    GPU_model: string | null;
    GPU_memory: number | null;
    storage: { devices?: number; size?: number; nvme_ssd?: boolean } | null;
    pricing: Record<
      string,
      Record<
        string,
        {
          ondemand?: string | null;
          spot_avg?: string | null;
          pct_savings_od?: number | null;
          reserved_1yr?: string | null;
          reserved_3yr?: string | null;
        }
      >
    >;
  }>;

  const filtered = typed
    .filter((i) => {
      if (q && !i.instance_type.toLowerCase().includes(q) && !i.family.toLowerCase().includes(q)) return false;
      if (family !== "all" && i.family !== family) return false;
      if (i.vCPU < minVcpu) return false;
      if (i.memory < minMem) return false;
      return true;
    })
    .map((i) => {
      const p = i.pricing[region]?.[os] || i.pricing["us-east-1"]?.linux || {};
      return {
        ...i,
        selected_pricing: {
          ondemand: p.ondemand ?? null,
          spot_avg: p.spot_avg ?? null,
          pct_savings_od: p.pct_savings_od ?? null,
          reserved_1yr: p.reserved_1yr ?? null,
          reserved_3yr: p.reserved_3yr ?? null,
        },
      };
    });

  const families = [...new Set(typed.map((i) => i.family))].sort();
  return jsonOk({
    service: "ec2",
    region,
    os,
    total: filtered.length,
    families,
    instances: filtered,
  });
}
