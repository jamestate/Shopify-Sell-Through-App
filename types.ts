
export interface ProductVariant {
  id: string;
  title: string;
  sku: string;
  onHand: number;
  sold: number;
  str: number;
  price: number;
  selectedOptions: {
    name: string;
    value: string;
  }[];
}

export interface RoadmapStep {
  title: string;
  description: string;
  status: 'complete' | 'active' | 'pending';
}

export enum Tab {
  ROADMAP = 'ROADMAP',
  ANALYTICS = 'ANALYTICS',
  CODE = 'CODE',
  SECURITY = 'SECURITY'
}
