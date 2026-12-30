export interface ServerInfo {
  cpu: CpuInfo;
  memory: MemoryInfo;
  disk: DiskInfo[];
  environment: MonitorConfigItem[];
  dynamic: MonitorConfigItem[];
}

export interface CpuInfo {
  cpu_name: string;
  physical_cores: string;
  logical_cores: string;
  cache_size_mb: number;
  cpu_usage_percentage: number;
  free_cpu_percentage: number;
}

export interface MemoryInfo {
  total_memory: number;
  available_memory: number;
  used_memory: number;
  process_memory_usage?: number;
  php_memory_usage?: number;
  memory_usage_rate: string;
}

export interface DiskInfo {
  filesystem: string;
  size: string;
  available: string;
  used: string;
  use_percentage: string;
  mounted_on: string;
}

export interface MonitorConfigItem {
  name: string;
  value: string;
  tags?: string[];
}
