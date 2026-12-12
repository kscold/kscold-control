export interface MetricProgressTone {
  iconClassName: string;
  barClassName: string;
}

const dangerTone = 'bg-red-500';

export function getCpuProgressTone(usage: number): MetricProgressTone {
  if (usage > 80) {
    return {
      iconClassName: 'text-red-400',
      barClassName: dangerTone,
    };
  }

  if (usage > 50) {
    return {
      iconClassName: 'text-fuchsia-400',
      barClassName: 'bg-fuchsia-500',
    };
  }

  return {
    iconClassName: 'text-violet-400',
    barClassName: 'bg-violet-500',
  };
}

export function getMemoryProgressTone(usage: number): MetricProgressTone {
  if (usage > 80) {
    return {
      iconClassName: 'text-red-400',
      barClassName: dangerTone,
    };
  }

  if (usage > 60) {
    return {
      iconClassName: 'text-cyan-300',
      barClassName: 'bg-cyan-400',
    };
  }

  return {
    iconClassName: 'text-sky-400',
    barClassName: 'bg-sky-500',
  };
}

export function getDiskProgressTone(usage: number): MetricProgressTone {
  if (usage > 90) {
    return {
      iconClassName: 'text-red-400',
      barClassName: dangerTone,
    };
  }

  if (usage > 75) {
    return {
      iconClassName: 'text-orange-300',
      barClassName: 'bg-orange-400',
    };
  }

  return {
    iconClassName: 'text-emerald-400',
    barClassName: 'bg-emerald-500',
  };
}
