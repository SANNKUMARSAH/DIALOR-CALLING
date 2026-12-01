// TypeScript interfaces for core entities
export interface Customer {
  id: string;
  name: string;
  phone: string;
  email: string;
  company: string;
  address: string;
  status: 'Active' | 'Inactive';
  createdAt: string; // ISO string
}

export interface Contact {
  id: string;
  name: string;
  phone: string;
  email: string;
  company: string;
  designation: string;
  category: string;
  notes: string;
  createdAt: string;
}

export interface Lead {
  id: string;
  name: string;
  phone: string;
  email: string;
  company: string;
  source: 'Website' | 'Facebook' | 'Google' | 'Referral' | 'Manual' | 'Other';
  status: 'New' | 'Contacted' | 'Interested' | 'Follow-up' | 'Converted' | 'Lost';
  priority: 'Low' | 'Medium' | 'High';
  assignedTo?: string; // team member id (optional)
  followUpDate?: string; // ISO date (optional)
  notes: string;
  createdAt: string;
}
