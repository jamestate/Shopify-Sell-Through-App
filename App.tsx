
import React, { useState, useEffect, useMemo } from 'react';
import { 
  LayoutDashboard, 
  BookOpen, 
  ShieldCheck, 
  Code2, 
  ChevronRight, 
  BarChart3, 
  RefreshCw,
  ShoppingBag,
  ExternalLink,
  Lock,
  Zap,
  Droplets,
  X,
  CheckCircle2,
  AlertCircle,
  Globe,
  TrendingUp,
  Clock,
  Activity,
  AlertTriangle,
  Server,
  ChevronDown,
  ChevronUp,
  Info,
  Link2
} from 'lucide-react';
import { 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer, 
  Cell,
  PieChart,
  Pie
} from 'recharts';
import { Tab, ProductVariant } from './types';
import { GRAPHQL_QUERY, SECURITY_CHECKLIST, BACKEND_HANDLER } from './constants';

const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState<Tab>(Tab.ROADMAP);
  const [isConnected, setIsConnected] = useState(false);
  const [showConnectModal, setShowConnectModal] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [data, setData] = useState<ProductVariant[]>([]);
  const [timeRange, setTimeRange] = useState<number>(30);
  
  // Connection Form State
  const [storeUrl, setStoreUrl] = useState('');
  const [accessToken, setAccessToken] = useState('');
  const [proxyUrl, setProxyUrl] = useState('');
  const [connectionError, setConnectionError] = useState<string | null>(null);

  // Leaky Bucket State
  const [bucketLevel, setBucketLevel] = useState(1000);

  /**
   * Enhanced Sanitizer:
   * 1. Removes protocols (http/https)
   * 2. Strips everything after the first slash (removes /admin, /products etc.)
   * 3. Handles bare handles (adds .myshopify.com)
   */
  const getSanitizedStoreUrl = (raw: string) => {
    let clean = raw.trim().toLowerCase();
    if (!clean) return '';
    // Remove protocol
    clean = clean.replace(/^https?:\/\//, '');
    // Split by slash and take the first part (the domain)
    clean = clean.split('/')[0];
    // Remove trailing dots/slashes just in case
    clean = clean.replace(/\/+$/, '').replace(/\.+$/, '');
    
    if (clean.length === 0) return '';
    
    // If no dots, assume it's a store handle
    if (!clean.includes('.')) {
      clean += '.myshopify.com';
    }
    return clean;
  };

  // Simulated data generator for fallback
  const loadMockData = (days: number) => {
    const multiplier = days / 30;
    const mockData: ProductVariant[] = [
      { id: '1', title: 'Summer Tee - Blue/L', sku: 'TEE-BL-L', onHand: 45, sold: Math.floor(155 * multiplier), price: 29.99, str: 0, selectedOptions: [] },
      { id: '2', title: 'Summer Tee - Red/M', sku: 'TEE-RD-M', onHand: 120, sold: Math.floor(30 * multiplier), price: 29.99, str: 0, selectedOptions: [] },
      { id: '3', title: 'Denim Jacket', sku: 'DJ-VINT-XL', onHand: 12, sold: Math.floor(88 * multiplier), price: 89.99, str: 0, selectedOptions: [] },
      { id: '4', title: 'Wool Beanie', sku: 'WB-BLK-OS', onHand: 200, sold: Math.floor(40 * multiplier), price: 15.00, str: 0, selectedOptions: [] },
      { id: '5', title: 'Leather Boots', sku: 'BT-BRW-10', onHand: 5, sold: Math.floor(45 * multiplier), price: 145.00, str: 0, selectedOptions: [] },
    ].map(item => {
      let displayName = item.title;
      if (displayName.length > 20) {
        displayName = displayName.substring(0, 20) + '...';
      }
      return {
        ...item,
        title: displayName,
        str: Number(((item.sold / (item.sold + item.onHand)) * 100).toFixed(1))
      };
    });
    setData(mockData);
  };

  // Real Data Fetching Logic strictly via Proxy
  const fetchShopifyData = async (days: number) => {
    setIsLoading(true);
    setConnectionError(null);

    if (!proxyUrl) {
      setConnectionError("A Proxy Server URL is required.");
      setIsLoading(false);
      return;
    }

    const sanitizedDomain = getSanitizedStoreUrl(storeUrl);
    
    /**
     * Logic for targetUrl:
     * If domain is provided, we construct the standard Shopify API path.
     * Otherwise, we assume the proxyUrl is the full functional endpoint.
     */
    let targetUrl = proxyUrl;
    if (!proxyUrl.includes('graphql')) {
      const shopifyEndpoint = `/admin/api/2025-01/graphql.json`;
      targetUrl = proxyUrl.endsWith('/') ? proxyUrl.slice(0, -1) + shopifyEndpoint : proxyUrl + shopifyEndpoint;
    }

    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'ngrok-skip-browser-warning': 'true',
      };
      
      // Only attach these if user provided them; otherwise proxy handles it
      if (accessToken) headers['X-Shopify-Access-Token'] = accessToken;
      if (sanitizedDomain) headers['X-Shopify-Shop-Domain'] = sanitizedDomain;

      // Calculate the date string for the orders query
      const pastDate = new Date();
      pastDate.setDate(pastDate.getDate() - days);
      const dateString = pastDate.toISOString();

      const response = await fetch(targetUrl, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          query: `
            query getInventory {
              products(first: 50) {
                edges {
                  node {
                    id
                    title
                    variants(first: 10) {
                      edges {
                        node {
                          id
                          title
                          sku
                          inventoryQuantity
                          price
                        }
                      }
                    }
                  }
                }
              }
              shop {
                name
                myshopifyDomain
              }
            }
          `
        }),
      });

      if (!response.ok) {
        const errorText = await response.text().catch(() => '');
        
        if (response.status === 401) throw new Error("Unauthorized (401). Check credentials.");
        if (response.status === 404) {
          // Clean up the suggested URL so it doesn't duplicate /api
          const cleanProxyUrl = proxyUrl.replace(/\/api\/?$/, '').replace(/\/$/, '');
          const suggestedUrl = `${cleanProxyUrl}/api`;
          
          let msg = `Not Found (404). `;
          if (errorText.includes('Cannot POST')) {
            msg += `The proxy server rejected the route. Make sure your Proxy URL is exactly: ${suggestedUrl}`;
          } else if (errorText.toLowerCase().includes('ngrok') || errorText.includes('ERR_NGROK')) {
            msg += `ngrok error. Ensure ngrok is forwarding to your proxy server's port (e.g., 8080), NOT the React app (3000).`;
          } else if (errorText.includes('Not Found') || errorText.includes('Not found') || errorText.includes('errors')) {
            msg += `Shopify returned 404. Check if your Store Domain is correct (e.g., your-store.myshopify.com).`;
          } else {
            msg += `Endpoint not found. Ensure your proxy URL is correct (e.g., ${suggestedUrl}) and ngrok is pointing to the right port.`;
          }
          throw new Error(msg);
        }
        if (response.status === 400) {
          let errData: any = {};
          try { errData = JSON.parse(errorText); } catch(e) {}
          if (errData.error) throw new Error(`Proxy Error (400): ${errData.error}. Did you forget to enter your Shopify Store Domain?`);
        }
        throw new Error(`Proxy error: ${response.status} ${response.statusText}`);
      }

      const result = await response.json();
      console.log("📦 RAW SHOPIFY PRODUCTS RESPONSE:", result);
      if (result.errors) throw new Error(result.errors[0].message);

      // 2. Attempt to fetch Orders for the 'sold' metric
      let salesByVariant: Record<string, number> = {};
      try {
        const ordersResponse = await fetch(targetUrl, {
          method: 'POST',
          headers,
          body: JSON.stringify({
            query: `
              query getRecentOrders {
                orders(first: 250, query: "created_at:>${dateString}") {
                  edges {
                    node {
                      lineItems(first: 50) {
                        edges {
                          node {
                            quantity
                            variant {
                              id
                            }
                          }
                        }
                      }
                    }
                  }
                }
              }
            `
          }),
        });
        
        const ordersResult = await ordersResponse.json();
        console.log("🛒 RAW SHOPIFY ORDERS RESPONSE:", ordersResult);
        
        if (!ordersResult.errors && ordersResult.data?.orders?.edges) {
          ordersResult.data.orders.edges.forEach((orderEdge: any) => {
            orderEdge.node.lineItems.edges.forEach((lineItemEdge: any) => {
              const variantId = lineItemEdge.node.variant?.id;
              const qty = lineItemEdge.node.quantity || 0;
              if (variantId) {
                salesByVariant[variantId] = (salesByVariant[variantId] || 0) + qty;
              }
            });
          });
        } else if (ordersResult.errors) {
          console.warn("Could not fetch orders (likely missing read_orders scope):", ordersResult.errors);
        }
      } catch (e) {
        console.warn("Failed to fetch orders for sales data:", e);
      }

      // 3. Map Real Data
      const realData: ProductVariant[] = [];
      const products = result.data?.products?.edges || [];
      
      products.forEach((productEdge: any) => {
        const product = productEdge.node;
        const variants = product.variants?.edges || [];
        
        variants.forEach((variantEdge: any) => {
          const variant = variantEdge.node;
          const onHand = variant.inventoryQuantity || 0;
          const sold = salesByVariant[variant.id] || 0;
          const total = onHand + sold;
          const str = total > 0 ? Number(((sold / total) * 100).toFixed(1)) : 0;
          
          const variantName = variant.title && variant.title !== 'Default Title' ? ` (${variant.title})` : '';
          let displayName = `${product.title}${variantName}`;
          
          if (displayName.length > 20) {
            displayName = displayName.substring(0, 20) + '...';
          }
          
          realData.push({
            id: variant.id,
            title: displayName,
            sku: variant.sku || 'N/A',
            onHand,
            sold,
            price: parseFloat(variant.price) || 0,
            str,
            selectedOptions: []
          });
        });
      });

      // Sort by STR descending, then by Sold descending
      realData.sort((a, b) => b.str - a.str || b.sold - a.sold);

      console.log("📊 FINAL MAPPED DATA:", realData);

      setData(realData);
      setIsConnected(true);
      setShowConnectModal(false);
      
      if (result.extensions?.cost?.throttleStatus?.currentlyAvailable) {
        setBucketLevel(result.extensions.cost.throttleStatus.currentlyAvailable);
      }

    } catch (err: any) {
      console.error("Proxy connection failure:", err);
      setConnectionError(err.message || "Failed to reach Shopify through the specified proxy.");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    const interval = setInterval(() => {
      setBucketLevel(prev => Math.min(1000, prev + 5));
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  const handleVerifyConnection = (e: React.FormEvent) => {
    e.preventDefault();
    fetchShopifyData(timeRange);
  };

  const startSimulation = () => {
    setIsConnected(true);
    setShowConnectModal(false);
    loadMockData(timeRange);
  };

  const handleTimeRangeChange = (days: number) => {
    setTimeRange(days);
    if (isConnected) fetchShopifyData(days);
  };

  const STR_COLORS = ['#10b981', '#3b82f6', '#f59e0b', '#ef4444', '#8b5cf6'];

  const statsSummary = useMemo(() => {
    if (data.length === 0) return { avg: 0, totalSold: 0, totalOnHand: 0 };
    const avg = data.reduce((acc, curr) => acc + curr.str, 0) / data.length;
    const totalSold = data.reduce((acc, curr) => acc + curr.sold, 0);
    const totalOnHand = data.reduce((acc, curr) => acc + curr.onHand, 0);
    return { avg: avg.toFixed(1), totalSold, totalOnHand };
  }, [data]);

  return (
    <div className="min-h-screen flex flex-col relative">
      <header className="bg-white/80 backdrop-blur-md border-b sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <div className="bg-green-600 p-2 rounded-lg">
              <ShoppingBag className="text-white w-5 h-5" />
            </div>
            <h1 className="text-xl font-bold tracking-tight text-slate-800">STR Architect</h1>
          </div>

          <nav className="hidden md:flex items-center space-x-8">
            <button onClick={() => setActiveTab(Tab.ROADMAP)} className={`flex items-center space-x-1 text-sm font-medium transition-colors ${activeTab === Tab.ROADMAP ? 'text-green-600' : 'text-slate-500 hover:text-slate-800'}`}>
              <BookOpen className="w-4 h-4" />
              <span>Roadmap</span>
            </button>
            <button onClick={() => setActiveTab(Tab.ANALYTICS)} className={`flex items-center space-x-1 text-sm font-medium transition-colors ${activeTab === Tab.ANALYTICS ? 'text-green-600' : 'text-slate-500 hover:text-slate-800'}`}>
              <BarChart3 className="w-4 h-4" />
              <span>Analytics</span>
            </button>
            <button onClick={() => setActiveTab(Tab.CODE)} className={`flex items-center space-x-1 text-sm font-medium transition-colors ${activeTab === Tab.CODE ? 'text-green-600' : 'text-slate-500 hover:text-slate-800'}`}>
              <Code2 className="w-4 h-4" />
              <span>API Logic</span>
            </button>
            <button onClick={() => setActiveTab(Tab.SECURITY)} className={`flex items-center space-x-1 text-sm font-medium transition-colors ${activeTab === Tab.SECURITY ? 'text-green-600' : 'text-slate-500 hover:text-slate-800'}`}>
              <ShieldCheck className="w-4 h-4" />
              <span>Security</span>
            </button>
          </nav>

          <div className="flex items-center space-x-4">
            {!isConnected ? (
              <button onClick={() => setShowConnectModal(true)} className="bg-slate-900 text-white px-4 py-2 rounded-lg text-sm font-semibold hover:bg-slate-800 transition shadow-sm">
                Connect Store
              </button>
            ) : (
              <div className="flex items-center space-x-2">
                <div className="flex flex-col items-end mr-2">
                  <div className="flex items-center space-x-1 text-[10px] font-bold text-slate-400">
                    <Droplets className="w-3 h-3 text-blue-400" />
                    <span>BUCKET: {Math.floor(bucketLevel)}/1000</span>
                  </div>
                  <div className="w-24 h-1 bg-slate-100 rounded-full mt-1 overflow-hidden">
                    <div className="h-full bg-blue-400 transition-all duration-300" style={{ width: `${(bucketLevel/1000)*100}%` }}></div>
                  </div>
                </div>
                <div className="flex items-center space-x-2 bg-green-50 px-3 py-1.5 rounded-full border border-green-100">
                  <CheckCircle2 className="w-4 h-4 text-green-500" />
                  <span className="text-xs font-bold text-green-700 uppercase tracking-wider">{getSanitizedStoreUrl(storeUrl).split('.')[0] || 'Store'}</span>
                </div>
              </div>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-7xl mx-auto px-4 py-8 w-full">
        {activeTab === Tab.ROADMAP && (
          <div className="space-y-8 animate-in fade-in duration-500">
            <section>
              <h2 className="text-3xl font-extrabold text-slate-900 mb-2">Technical Implementation Roadmap</h2>
              <p className="text-slate-500 max-w-2xl mb-8">Architecting a scalable solution for Shopify inventory performance tracking.</p>
              
              <div className="grid md:grid-cols-2 lg:grid-cols-5 gap-6">
                {[
                  { icon: ShieldCheck, title: "1. Auth Config", desc: "Securely input and verify your Shopify Admin Access Token.", status: 'complete' },
                  { icon: Code2, title: "2. GQL Queries", desc: "Batch inventoryItem and selectedOptions requests.", status: 'complete' },
                  { icon: Link2, title: "3. Proxy Auth", desc: "Mandatory proxy routing for browser-based CORS bypass.", status: 'complete' },
                  { icon: RefreshCw, title: "4. STR Engine", desc: "Aggregate 30/60/90 day inventory velocity.", status: 'complete' },
                  { icon: LayoutDashboard, title: "5. Visualization", desc: "Reactive UI for inventory performance.", status: 'complete' }
                ].map((step, i) => (
                  <div key={i} className="bg-white p-6 rounded-2xl shadow-sm border border-slate-100 hover:border-green-200 transition-all duration-300">
                    <div className="w-12 h-12 rounded-xl flex items-center justify-center mb-4 bg-green-100 text-green-600">
                      <step.icon className="w-6 h-6" />
                    </div>
                    <h3 className="font-bold text-slate-800 mb-2 text-sm">{step.title}</h3>
                    <p className="text-xs text-slate-500 leading-relaxed">{step.desc}</p>
                    <div className="mt-4 flex items-center text-[10px] font-bold uppercase tracking-wider">
                      <span className="text-green-600">COMPLETE</span>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            <div className="bg-slate-900 rounded-3xl p-8 text-white relative overflow-hidden shadow-2xl">
               <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
                  <div className="max-w-xl">
                    <div className="flex items-center space-x-2 mb-4">
                      <TrendingUp className="text-green-400 w-5 h-5" />
                      <h3 className="text-2xl font-bold">Proxy-First Connectivity</h3>
                    </div>
                    <p className="text-slate-300 text-lg mb-6 leading-relaxed">
                      To comply with Shopify's security standards, all Admin API requests are now routed through a <span className="text-white font-bold underline decoration-blue-500">Middleware Proxy</span>. Direct browser connections are disabled to prevent CORS failures.
                    </p>
                    <div className="flex items-center space-x-4">
                      <div className="bg-white/10 p-3 rounded-xl border border-white/10 text-xs font-mono text-blue-400 flex items-center space-x-2">
                        <Link2 className="w-3 h-3" />
                        <span>PROXY ENFORCED</span>
                      </div>
                      <div className="flex items-center space-x-2 text-slate-400 text-sm">
                        <Globe className="w-4 h-4" />
                        <span>2025-01 API: ACTIVE</span>
                      </div>
                    </div>
                  </div>
                  <div className="flex-shrink-0 bg-white/5 rounded-3xl p-8 border border-white/10">
                     <div className="flex items-center justify-between mb-4">
                        <Activity className="w-5 h-5 text-blue-400" />
                        <span className="text-[10px] font-bold uppercase tracking-widest text-slate-500">Proxy Health</span>
                     </div>
                     <div className="h-24 w-48 flex items-end space-x-1">
                        {[40, 70, 45, 90, 65, 80, 50, 85, 95].map((h, i) => (
                          <div key={i} className="flex-1 bg-blue-500/30 rounded-t-sm animate-pulse" style={{ height: `${h}%`, animationDelay: `${i*100}ms` }}></div>
                        ))}
                     </div>
                  </div>
               </div>
            </div>
          </div>
        )}

        {activeTab === Tab.ANALYTICS && (
          <div className="space-y-8 animate-in slide-in-from-bottom-4 duration-500">
            {!isConnected ? (
              <div className="h-96 flex flex-col items-center justify-center text-center p-8 bg-white rounded-3xl border-2 border-dashed border-slate-200">
                <Lock className="w-12 h-12 text-slate-300 mb-4" />
                <h3 className="text-xl font-bold text-slate-800">Connection Required</h3>
                <p className="text-slate-500 mt-2 mb-6 max-w-sm">Sell-Through rates require a secure connection via a Proxy Middleware.</p>
                <button onClick={() => setShowConnectModal(true)} className="bg-green-600 text-white px-8 py-3 rounded-full font-bold hover:bg-green-700 transition flex items-center space-x-2">
                  <ShieldCheck className="w-5 h-5" />
                  <span>Setup Proxy Connection</span>
                </button>
              </div>
            ) : (
              <>
                <div className="flex items-center justify-between">
                  <h2 className="text-2xl font-bold text-slate-900">Inventory Velocity</h2>
                  <div className="bg-white p-1 rounded-xl shadow-sm border border-slate-100 flex items-center">
                    {[30, 60, 90].map(days => (
                      <button 
                        key={days} 
                        onClick={() => handleTimeRangeChange(days)}
                        className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all ${timeRange === days ? 'bg-slate-900 text-white shadow-md' : 'text-slate-500 hover:text-slate-900'}`}
                      >
                        {days} Days
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid md:grid-cols-4 gap-6">
                  <div className="bg-white p-6 rounded-2xl border border-slate-100 shadow-sm">
                    <p className="text-sm font-medium text-slate-500 mb-2">Avg STR</p>
                    <h4 className="text-3xl font-bold text-slate-900">{statsSummary.avg}%</h4>
                  </div>
                  <div className="bg-white p-6 rounded-2xl border border-slate-100 shadow-sm">
                    <p className="text-sm font-medium text-slate-500 mb-2">Units Sold ({timeRange}d)</p>
                    <h4 className="text-3xl font-bold text-slate-900">{statsSummary.totalSold}</h4>
                  </div>
                  <div className="bg-white p-6 rounded-2xl border border-slate-100 shadow-sm">
                    <p className="text-sm font-medium text-slate-500 mb-2">Total On-Hand</p>
                    <h4 className="text-3xl font-bold text-slate-900">{statsSummary.totalOnHand}</h4>
                  </div>
                  <div className="bg-white p-6 rounded-2xl border border-slate-100 shadow-sm bg-blue-50/30 border-blue-100">
                    <p className="text-sm font-bold text-blue-600 mb-2">API Credits</p>
                    <h4 className="text-3xl font-bold text-blue-700">{Math.floor(bucketLevel)}</h4>
                  </div>
                </div>

                <div className="grid lg:grid-cols-3 gap-8">
                  <div className="lg:col-span-2 bg-white p-8 rounded-3xl border border-slate-100 shadow-sm">
                    <h3 className="text-xl font-bold mb-8">Performance Breakdown</h3>
                    {data.length === 0 ? (
                      <div className="h-[400px] flex flex-col items-center justify-center text-slate-400">
                        <AlertTriangle className="w-12 h-12 mb-4 text-slate-300" />
                        <p className="font-medium">No products or inventory found.</p>
                        <p className="text-sm mt-1">Check your store data or API permissions.</p>
                      </div>
                    ) : (
                      <div className="h-[400px]">
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={data} layout="vertical">
                            <CartesianGrid strokeDasharray="3 3" horizontal={true} vertical={false} stroke="#f1f5f9" />
                            <XAxis type="number" axisLine={false} tickLine={false} unit="%" />
                            <YAxis dataKey="title" type="category" axisLine={false} tickLine={false} width={160} tick={{ fontSize: 12 }} />
                            <Tooltip 
                              contentStyle={{borderRadius: '16px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)'}}
                            />
                            <Bar dataKey="str" radius={[0, 8, 8, 0]} barSize={32}>
                              {data.map((entry, index) => (
                                <Cell key={`cell-${index}`} fill={STR_COLORS[index % STR_COLORS.length]} />
                              ))}
                            </Bar>
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    )}
                  </div>

                  <div className="bg-white p-8 rounded-3xl border border-slate-100 shadow-sm overflow-auto">
                    <h3 className="text-xl font-bold mb-4">Stock Overview</h3>
                    {data.length === 0 ? (
                      <div className="text-center text-slate-400 py-8">
                        <p className="text-sm">No stock data available</p>
                      </div>
                    ) : (
                      <div className="space-y-4">
                        {data.slice(0, 10).map((item, i) => (
                          <div key={item.id} className="flex items-center justify-between text-sm p-2 hover:bg-slate-50 rounded-lg">
                            <span className="font-medium text-slate-600 truncate mr-4" title={item.title}>{item.title}</span>
                            <span className="font-bold text-slate-900 whitespace-nowrap">{item.onHand} units</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </>
            )}
          </div>
        )}

        {activeTab === Tab.CODE && (
          <div className="space-y-8 animate-in fade-in duration-500">
             <section>
                <div className="bg-blue-50 border border-blue-100 p-6 rounded-2xl mb-8 flex items-start space-x-4">
                  <AlertCircle className="text-blue-600 w-6 h-6 flex-shrink-0" />
                  <div>
                    <h3 className="font-bold text-blue-900 mb-1 text-sm">Proxy Enforcement</h3>
                    <p className="text-blue-800 text-xs leading-relaxed">
                      This application strictly requires a **Proxy Middleware**. The browser cannot contact Shopify Admin API directly due to same-origin policies. The handler below shows the required Node.js architecture.
                    </p>
                  </div>
                </div>
                <h3 className="text-xl font-bold mb-4 flex items-center space-x-2">
                  <Server className="w-5 h-5" />
                  <span>Mandatory Proxy Logic</span>
                </h3>
                <div className="bg-slate-900 rounded-2xl p-6 text-slate-300 font-mono text-sm overflow-auto max-h-[600px]">
                   <pre><code>{BACKEND_HANDLER}</code></pre>
                </div>
             </section>
          </div>
        )}

        {activeTab === Tab.SECURITY && (
          <div className="space-y-8 animate-in zoom-in-95 duration-500">
             <div className="max-w-3xl mx-auto">
                <div className="bg-white p-10 rounded-[2rem] border border-slate-100 shadow-xl shadow-slate-200/50">
                   <div className="w-16 h-16 bg-blue-100 rounded-3xl flex items-center justify-center mb-6">
                      <ShieldCheck className="w-8 h-8 text-blue-600" />
                   </div>
                   <h2 className="text-3xl font-bold text-slate-900 mb-2">Shopify API Security Protocol</h2>
                   <div className="space-y-4 mb-10">
                      {SECURITY_CHECKLIST.map((item, i) => (
                        <div key={i} className="flex items-start space-x-4 p-4 rounded-xl hover:bg-slate-50 transition border border-transparent hover:border-slate-100">
                           <div className="w-6 h-6 rounded-full bg-green-100 text-green-600 flex items-center justify-center flex-shrink-0 mt-0.5">
                              <ChevronRight className="w-4 h-4" />
                           </div>
                           <p className="text-slate-700 leading-relaxed font-medium">{item}</p>
                        </div>
                      ))}
                   </div>
                </div>
             </div>
          </div>
        )}
      </main>

      {showConnectModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm" onClick={() => !isLoading && setShowConnectModal(false)}></div>
          <div className="relative bg-white w-full max-w-md rounded-3xl shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200">
            <div className="p-8">
              <div className="flex items-center justify-between mb-6">
                <div className="flex items-center space-x-3">
                  <div className="bg-blue-600 p-2 rounded-xl">
                    <Server className="text-white w-5 h-5" />
                  </div>
                  <h3 className="text-xl font-bold text-slate-900">Proxy Connection</h3>
                </div>
                {!isLoading && <button onClick={() => setShowConnectModal(false)}><X className="w-5 h-5" /></button>}
              </div>

              <form onSubmit={handleVerifyConnection} className="space-y-5">
                <div className="pt-2">
                  <label className="block text-xs font-bold text-blue-600 uppercase tracking-widest mb-2 flex items-center space-x-2">
                    <Link2 className="w-3 h-3" />
                    <span>Proxy Server URL</span>
                  </label>
                  <input 
                    type="text"
                    placeholder="https://your-middleware-proxy.com"
                    className="w-full bg-blue-50/50 border border-blue-200 rounded-xl px-4 py-3 text-sm outline-none focus:ring-2 focus:ring-blue-500 transition"
                    value={proxyUrl}
                    onChange={(e) => setProxyUrl(e.target.value)}
                    required
                  />
                  <div className="mt-3 bg-blue-50 p-3 rounded-xl border border-blue-100">
                    <p className="text-[10px] text-blue-700 leading-relaxed italic">
                      <strong>Proxy Server required:</strong> This URL will be called directly. If store details are not provided below, they must be configured within your proxy server.
                    </p>
                  </div>
                </div>

                <div className="border-t pt-4 space-y-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-400 uppercase tracking-widest mb-2">Shopify Store Domain (Optional)</label>
                    <input 
                      type="text"
                      placeholder="my-store.myshopify.com"
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 focus:ring-2 focus:ring-blue-500 outline-none transition"
                      value={storeUrl}
                      onChange={(e) => setStoreUrl(e.target.value)}
                    />
                    <p className="mt-1 text-[10px] text-slate-400">Only required if your proxy expects an 'X-Shopify-Shop-Domain' header.</p>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-400 uppercase tracking-widest mb-2">Admin Access Token (Optional)</label>
                    <input 
                      type="password"
                      placeholder="shpat_..."
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 focus:ring-2 focus:ring-blue-500 outline-none transition"
                      value={accessToken}
                      onChange={(e) => setAccessToken(e.target.value)}
                    />
                    <p className="mt-1 text-[10px] text-slate-400">Only required if your proxy expects an 'X-Shopify-Access-Token' header.</p>
                  </div>
                </div>

                {connectionError && (
                  <div className="p-4 rounded-xl border bg-red-50 border-red-100 flex flex-col space-y-3">
                    <div className="flex items-start space-x-2">
                       <AlertCircle className="w-4 h-4 text-red-600 flex-shrink-0 mt-0.5" />
                       <span className="text-xs font-semibold text-red-600">
                         {connectionError}
                       </span>
                    </div>
                    <button 
                      type="button"
                      onClick={startSimulation}
                      className="bg-slate-800 hover:bg-slate-900 text-white text-[10px] font-bold uppercase py-2 px-3 rounded-lg transition-colors flex items-center justify-center space-x-2"
                    >
                      <LayoutDashboard className="w-3 h-3" />
                      <span>Continue to Simulation Mode</span>
                    </button>
                  </div>
                )}

                <button 
                  type="submit"
                  disabled={isLoading}
                  className="w-full bg-slate-900 text-white font-bold py-4 rounded-2xl flex items-center justify-center space-x-2 disabled:opacity-50 hover:bg-slate-800 transition shadow-lg shadow-slate-900/20"
                >
                  {isLoading ? <RefreshCw className="w-5 h-5 animate-spin" /> : <span>Establish Proxy Connection</span>}
                </button>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default App;
