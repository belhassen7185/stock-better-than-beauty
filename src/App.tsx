import { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, type User as FirebaseUser } from 'firebase/auth';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  ExternalLink,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  Plus,
  RotateCcw,
  User,
  X,
} from 'lucide-react';
import { AdminPasswordModal } from './components/AdminPasswordModal.tsx';
import { InventoryTableView } from './components/InventoryTableView.tsx';
import { LoginView } from './components/LoginView.tsx';
import { LowStockAlertsView } from './components/LowStockAlertsView.tsx';
import { MovementsView } from './components/MovementsView.tsx';
import { OverviewView } from './components/OverviewView.tsx';
import { ProductModal } from './components/ProductModal.tsx';
import { auth } from './firebase.ts';
import {
  adjustProductStockInDb,
  createProductInDb,
  deleteProductInDb,
  ensureWorkspaceSeeded,
  resetCatalogInDb,
  restockBatchInDb,
  subscribeInventory,
  updateProductInDb,
} from './firebase/inventoryService.ts';
import type {
  MovementType,
  Product,
  ProductCategory,
  ProductInput,
  StockMovement,
} from './types/inventory.ts';
import { exportInventoryCsv, getStockStatus } from './utils/inventoryUtils.ts';

type NavTab = 'overview' | 'inventory' | 'alerts' | 'movements';

interface ToastState {
  id: number;
  kind: 'info' | 'warning' | 'error';
  message: string;
}

const TAB_TITLES: Record<NavTab, string> = {
  overview: 'Vue d’ensemble',
  inventory: 'Inventaire produits',
  alerts: 'Alertes niveau bas',
  movements: 'Journal des mouvements',
};

export default function App() {
  const [products, setProducts] = useState<Product[]>([]);
  const [movements, setMovements] = useState<StockMovement[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<NavTab>('overview');
  const [selectedCategory, setSelectedCategory] = useState<ProductCategory | 'Toutes'>('Toutes');
  const [selectedProductId, setSelectedProductId] = useState<string | null>(null);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [busyProductId, setBusyProductId] = useState<string | null>(null);
  const [isBatchBusy, setIsBatchBusy] = useState(false);
  const [modalBusy, setModalBusy] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [authSession, setAuthSession] = useState<{
    token: string;
    userName: string;
  } | null>(null);
  const [sessionNotice, setSessionNotice] = useState<string | null>(null);
  const [adminPassword, setAdminPassword] = useState<string | null>(null);
  const [adminModalTarget, setAdminModalTarget] = useState<
    | { kind: 'edit-product'; product: Product }
    | { kind: 'delete-product'; product: Product }
    | { kind: 'update-threshold'; product: Product; minStock: number }
    | { kind: 'reset-catalog' }
    | null
  >(null);

  const currentUserName = authSession?.userName ?? '';

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
      if (!user) {
        setAuthSession(null);
        setProducts([]);
        setMovements([]);
      }
    });
    return () => unsubscribe();
  }, []);

  const handleSessionExpired = useCallback((notice?: string) => {
    setAuthSession(null);
    setAdminPassword(null);
    setAdminModalTarget(null);
    setSelectedProductId(null);
    setIsCreateModalOpen(false);
    setSessionNotice(notice ?? 'Session expirée. Veuillez vous reconnecter.');
  }, []);

  const handleUserNameChange = useCallback((name: string) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    setAuthSession((prev) => (prev ? { ...prev, userName: trimmed } : prev));
  }, []);

  const showToast = useCallback((kind: ToastState['kind'], message: string) => {
    const id = Date.now();
    setToast({ id, kind, message });
    window.setTimeout(() => {
      setToast((current) => (current?.id === id ? null : current));
    }, 4000);
  }, []);

  const connectFirestore = useCallback(() => {
    if (!firebaseUser || !authSession) return () => {};
    let active = true;
    let unsubscribe: (() => void) | null = null;

    setLoading(true);
    setLoadError(null);

    void ensureWorkspaceSeeded(firebaseUser.uid, authSession.userName)
      .then(() => {
        if (!active) return;
        let receivedProducts = false;
        unsubscribe = subscribeInventory(
          firebaseUser.uid,
          (nextProducts) => {
            if (!active) return;
            receivedProducts = true;
            setProducts(nextProducts);
            setLoading(false);
          },
          (nextMovements) => {
            if (!active) return;
            setMovements(nextMovements);
            if (receivedProducts) {
              setLoading(false);
            }
          },
          (err) => {
            if (!active) return;
            setLoadError(
              err.message.includes('Missing or insufficient permissions')
                ? 'Permissions Firestore refusées pour ce compte.'
                : 'Impossible de synchroniser les données avec la base.'
            );
            setLoading(false);
          }
        );
      })
      .catch((err) => {
        if (!active) return;
        setLoadError(
          err instanceof Error
            ? err.message
            : 'Erreur de connexion à la base de données.'
        );
        setLoading(false);
      });

    return () => {
      active = false;
      unsubscribe?.();
    };
  }, [firebaseUser, authSession]);

  useEffect(() => {
    if (firebaseUser && authSession) {
      return connectFirestore();
    }
    return undefined;
  }, [firebaseUser, authSession, connectFirestore]);

  const selectedProduct = useMemo(
    () => products.find((p) => p.id === selectedProductId) ?? null,
    [products, selectedProductId]
  );

  async function verifyAdminAccess(password: string): Promise<boolean> {
    if (!authSession) return false;
    const response = await fetch('/api/admin/verify', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authSession.token}`,
      },
      body: JSON.stringify({ password }),
    });
    if (response.status === 401) {
      const body = (await response.json().catch(() => ({}))) as { error?: string };
      const msg = body.error ?? 'Mot de passe administrateur incorrect.';
      if (msg.toLowerCase().includes('session') || msg.toLowerCase().includes('authentification')) {
        handleSessionExpired();
        return false;
      }
      throw new Error(msg);
    }
    if (!response.ok) {
      throw new Error('Mot de passe administrateur incorrect.');
    }
    return true;
  }

  async function handleAdjustStock(
    productId: string,
    delta: number,
    reason?: string,
    type?: MovementType,
    userName?: string
  ) {
    if (!firebaseUser || !authSession) return;
    const previous = products.find((p) => p.id === productId);
    if (!previous) return;

    setBusyProductId(productId);
    try {
      const nextStock = await adjustProductStockInDb(
        firebaseUser.uid,
        previous,
        delta,
        reason,
        type,
        userName || currentUserName
      );

      const prevStatus = getStockStatus(previous);
      const nextStatus = getStockStatus({
        stock: nextStock,
        minStock: previous.minStock,
      });
      if (nextStatus === 'out' && prevStatus !== 'out') {
        showToast('warning', `Rupture de stock : ${previous.name}`);
      } else if (nextStatus === 'low' && prevStatus === 'ok') {
        showToast(
          'warning',
          `Alerte niveau bas : ${previous.name} (${nextStock} u.)`
        );
      } else if (nextStatus === 'ok' && prevStatus !== 'ok') {
        showToast('info', `Alerte résolue pour ${previous.name}`);
      }
    } catch (err) {
      showToast(
        'error',
        err instanceof Error ? err.message : 'Erreur lors de la mise à jour.'
      );
    } finally {
      setBusyProductId(null);
    }
  }

  async function handleRestockProduct(product: Product) {
    const delta = Math.max(1, product.targetStock - product.stock);
    await handleAdjustStock(
      product.id,
      delta,
      `Réapprovisionnement cible (${product.targetStock} u.)`,
      'in'
    );
  }

  async function handleRestockAllAlerts(productIds: string[]) {
    if (!firebaseUser || !authSession || productIds.length === 0) return;
    setIsBatchBusy(true);
    try {
      const targets = products.filter((p) => productIds.includes(p.id));
      const updatedCount = await restockBatchInDb(
        firebaseUser.uid,
        targets,
        'Réapprovisionnement groupé au stock cible',
        currentUserName
      );
      showToast(
        'info',
        `${updatedCount} référence${updatedCount > 1 ? 's' : ''} réapprovisionnée${updatedCount > 1 ? 's' : ''}.`
      );
    } catch (err) {
      showToast(
        'error',
        err instanceof Error ? err.message : 'Erreur réseau.'
      );
    } finally {
      setIsBatchBusy(false);
    }
  }

  async function handleUpdateProduct(
    productId: string,
    patch: Partial<Product>,
    passwordOverride?: string
  ) {
    if (!firebaseUser || !authSession) return false;
    const target = products.find((p) => p.id === productId);
    if (!target) return false;

    const activePassword = passwordOverride ?? adminPassword;
    if (!activePassword) {
      setAdminModalTarget({
        kind: 'update-threshold',
        product: target,
        minStock: patch.minStock ?? target.minStock,
      });
      return false;
    }

    setBusyProductId(productId);
    try {
      const verified = await verifyAdminAccess(activePassword);
      if (!verified) return false;

      await updateProductInDb(
        firebaseUser.uid,
        target,
        patch,
        products,
        currentUserName
      );
      showToast('info', `Produit modifié : ${patch.name?.trim() || target.name}`);
      return true;
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Erreur lors de la sauvegarde.';
      setModalError(message);
      showToast('error', message);
      return false;
    } finally {
      setBusyProductId(null);
    }
  }

  async function handleCreateProduct(input: ProductInput) {
    if (!firebaseUser || !authSession) return;
    setModalBusy(true);
    setModalError(null);
    try {
      const created = await createProductInDb(
        firebaseUser.uid,
        input,
        products,
        currentUserName
      );
      setIsCreateModalOpen(false);
      showToast('info', `Produit ajouté : ${created.name}`);
    } catch (err) {
      setModalError(
        err instanceof Error ? err.message : 'Erreur lors de la création.'
      );
    } finally {
      setModalBusy(false);
    }
  }

  async function handleDeleteProduct(productId: string, passwordOverride?: string) {
    if (!firebaseUser || !authSession) return;
    const activePassword = passwordOverride ?? adminPassword;
    if (!activePassword) {
      showToast('error', 'Authentification administrateur requise.');
      return;
    }
    setBusyProductId(productId);
    try {
      const verified = await verifyAdminAccess(activePassword);
      if (!verified) return;

      await deleteProductInDb(productId);
      setSelectedProductId(null);
      setAdminPassword(null);
      showToast('info', 'Produit supprimé du catalogue.');
    } catch (err) {
      showToast(
        'error',
        err instanceof Error ? err.message : 'Erreur lors de la suppression.'
      );
    } finally {
      setBusyProductId(null);
    }
  }

  function requestAdminEdit(product: Product) {
    setAdminModalTarget({ kind: 'edit-product', product });
  }

  function requestAdminDelete(product: Product) {
    setAdminModalTarget({ kind: 'delete-product', product });
  }

  async function handleResetCatalog(password: string) {
    if (!firebaseUser || !authSession) return;
    try {
      const verified = await verifyAdminAccess(password);
      if (!verified) return;

      await resetCatalogInDb(
        firebaseUser.uid,
        currentUserName,
        products,
        movements
      );
      setSelectedProductId(null);
      setAdminPassword(null);
      showToast('info', 'Catalogue Better Than Beauty réinitialisé.');
    } catch {
      showToast('error', 'Impossible de réinitialiser le catalogue.');
    }
  }

  function navigateToInventory(category: ProductCategory | 'Toutes' = 'Toutes') {
    setSelectedCategory(category);
    setActiveTab('inventory');
    setMobileMenuOpen(false);
  }

  const navItems: Array<{
    id: NavTab;
    label: string;
    icon: typeof LayoutDashboard;
    count?: number;
  }> = [
    { id: 'overview', label: 'Vue d’ensemble', icon: LayoutDashboard },
    { id: 'inventory', label: 'Inventaire', icon: Package },
    { id: 'movements', label: 'Mouvements', icon: History },
  ];

  const sidebarContent = (
    <div className="h-full flex flex-col bg-white border-r border-zinc-200">
      <div className="px-6 h-16 flex items-center border-b border-zinc-200 shrink-0">
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            setActiveTab('overview');
            setMobileMenuOpen(false);
          }}
          aria-label="Accueil"
          className="inline-flex items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-800"
        >
          <img
            src="/assets/aistudio/BB01-1_ef32889f.svg"
            alt="Logo de l’application"
            className="w-11 h-11 object-contain"
          />
        </a>
      </div>

      <nav className="flex-1 p-3 space-y-1 overflow-y-auto" aria-label="Navigation principale">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setActiveTab(item.id);
                setMobileMenuOpen(false);
              }}
              className={`w-full min-h-[42px] px-3 py-2 rounded-lg flex items-center justify-between gap-2 text-sm font-medium transition-colors whitespace-nowrap ${
                isActive
                  ? 'bg-zinc-900 text-white'
                  : 'text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900'
              }`}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Icon className="w-4 h-4 shrink-0" strokeWidth={1.85} />
                <span className="truncate">{item.label}</span>
              </span>
              {typeof item.count === 'number' && item.count > 0 && (
                <span
                  className={`font-mono tabular-nums text-xs px-1.5 py-0.5 rounded ${
                    isActive
                      ? 'bg-amber-500 text-zinc-950 font-semibold'
                      : 'bg-amber-100 text-amber-800 font-semibold'
                  }`}
                >
                  {item.count}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="p-4 border-t border-zinc-200 space-y-2">
        <div className="px-3 py-2 flex items-center justify-between gap-2 text-xs text-zinc-600">
          <span className="flex items-center gap-2 min-w-0">
            <User className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
            <span className="font-medium text-zinc-900 truncate">
              {currentUserName}
            </span>
          </span>
          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen(false);
              setAuthSession(null);
              setAdminPassword(null);
              setAdminModalTarget(null);
              setSelectedProductId(null);
              setIsCreateModalOpen(false);
              setSessionNotice(null);
            }}
            aria-label="Se déconnecter"
            title="Se déconnecter"
            className="p-1.5 rounded-md text-zinc-500 hover:text-zinc-900 hover:bg-zinc-100 shrink-0"
          >
            <LogOut className="w-3.5 h-3.5" />
          </button>
        </div>

        <a
          href="https://better-than-beauty.com/tous-nos-produits/"
          target="_blank"
          rel="noreferrer"
          className="w-full min-h-[40px] px-3 py-2 rounded-lg border border-zinc-200 text-xs font-medium text-zinc-700 hover:bg-zinc-50 hover:text-zinc-900 flex items-center justify-between gap-2 whitespace-nowrap"
        >
          <span>Boutique en ligne</span>
          <ExternalLink className="w-3.5 h-3.5 shrink-0" />
        </a>

        <button
          type="button"
          onClick={() => {
            setMobileMenuOpen(false);
            setAdminModalTarget({ kind: 'reset-catalog' });
          }}
          className="w-full min-h-[36px] px-3 py-1.5 rounded-lg text-xs text-zinc-500 hover:text-zinc-800 hover:bg-zinc-50 flex items-center gap-2 whitespace-nowrap"
        >
          <RotateCcw className="w-3.5 h-3.5 shrink-0" />
          <span>Réinitialiser le catalogue</span>
        </button>
      </div>
    </div>
  );

  if (!authReady) {
    return (
      <div className="min-h-screen bg-zinc-50 flex items-center justify-center p-6">
        <div className="w-8 h-8 rounded-full border-2 border-zinc-300 border-t-zinc-900 animate-spin" />
      </div>
    );
  }

  if (!firebaseUser || !authSession) {
    return (
      <LoginView
        firebaseUser={firebaseUser}
        initialNotice={sessionNotice}
        onLoginSuccess={(session) => {
          setSessionNotice(null);
          setAuthSession(session);
        }}
      />
    );
  }

  return (
    <div id="top" className="min-h-screen flex bg-zinc-50 text-zinc-900">
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden flex bg-zinc-950/40"
          onClick={() => setMobileMenuOpen(false)}
        >
          <div className="w-72 h-full" onClick={(e) => e.stopPropagation()}>
            {sidebarContent}
          </div>
        </div>
      )}

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 h-16 bg-white/95 backdrop-blur-xs border-b border-zinc-200 px-4 sm:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Ouvrir le menu"
              className="lg:hidden w-10 h-10 rounded-lg border border-zinc-200 flex items-center justify-center text-zinc-700 hover:bg-zinc-50 shrink-0"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="hidden sm:inline text-zinc-400 whitespace-nowrap">
                Gestion de stock
              </span>
              <span className="hidden sm:inline text-zinc-300" aria-hidden="true">
                /
              </span>
              <h1 className="font-semibold text-zinc-900 truncate">
                {TAB_TITLES[activeTab]}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              disabled={products.length === 0}
              onClick={() => exportInventoryCsv(products)}
              className={`${
                activeTab === 'overview' ? 'inline-flex' : 'hidden sm:inline-flex'
              } items-center justify-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-lg border border-zinc-200 bg-white text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-50 whitespace-nowrap shrink-0`}
            >
              <Download className="w-3.5 h-3.5" />
              <span>Exporter CSV</span>
            </button>

            {activeTab !== 'overview' && (
              <button
                type="button"
                onClick={() => {
                  setModalError(null);
                  setIsCreateModalOpen(true);
                }}
                className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-4 py-2 rounded-lg bg-zinc-900 text-white text-xs font-medium hover:bg-zinc-800 whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Nouveau produit</span>
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-8 max-w-[1320px] w-full mx-auto">
          {loading ? (
            <div className="space-y-6" aria-busy="true" aria-label="Chargement de l’inventaire">
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                {[0, 1, 2, 3].map((k) => (
                  <div
                    key={k}
                    className="h-28 bg-white border border-zinc-200 rounded-xl p-5 animate-pulse"
                  />
                ))}
              </div>
              <div className="h-80 bg-white border border-zinc-200 rounded-xl animate-pulse" />
            </div>
          ) : loadError ? (
            <div className="bg-white border border-red-200 rounded-xl p-8 text-center">
              <p className="text-sm font-medium text-red-700">{loadError}</p>
              <button
                type="button"
                onClick={() => connectFirestore()}
                className="mt-4 min-h-[40px] px-4 py-2 rounded-lg bg-zinc-900 text-white text-xs font-medium"
              >
                Réessayer
              </button>
            </div>
          ) : (
            <>
              {activeTab === 'overview' && (
                <OverviewView
                  products={products}
                  movements={movements}
                  busyProductId={busyProductId}
                  onAdjustStock={handleAdjustStock}
                  onRestockProduct={handleRestockProduct}
                  onSelectProduct={requestAdminEdit}
                  onNavigateAlerts={() => setActiveTab('alerts')}
                  onNavigateInventory={navigateToInventory}
                  onNavigateMovements={() => setActiveTab('movements')}
                />
              )}

              {activeTab === 'inventory' && (
                <InventoryTableView
                  products={products}
                  selectedCategory={selectedCategory}
                  onCategoryChange={setSelectedCategory}
                  busyProductId={busyProductId}
                  currentUserName={currentUserName}
                  onUserNameChange={handleUserNameChange}
                  onRecordSale={async (product, quantity, userName) => {
                    await handleAdjustStock(
                      product.id,
                      -quantity,
                      `En vente (${quantity} u.)`,
                      'out',
                      userName
                    );
                    showToast(
                      'info',
                      `Stock mis à jour par ${userName} (${product.name} : -${quantity})`
                    );
                  }}
                  onRecordReturn={async (product, quantity, userName) => {
                    await handleAdjustStock(
                      product.id,
                      quantity,
                      `Retour en stock (${quantity} u.)`,
                      'in',
                      userName
                    );
                    showToast(
                      'info',
                      `Retour en stock par ${userName} (${product.name} : +${quantity})`
                    );
                  }}
                  onSelectProduct={requestAdminEdit}
                  onDeleteProduct={requestAdminDelete}
                  onOpenCreateModal={() => {
                    setModalError(null);
                    setIsCreateModalOpen(true);
                  }}
                />
              )}

              {activeTab === 'alerts' && (
                <LowStockAlertsView
                  products={products}
                  busyProductId={busyProductId}
                  isBatchBusy={isBatchBusy}
                  onRestockProduct={handleRestockProduct}
                  onRestockAllAlerts={handleRestockAllAlerts}
                  onUpdateThreshold={async (id, minStock) => {
                    await handleUpdateProduct(id, { minStock });
                  }}
                  onSelectProduct={requestAdminEdit}
                />
              )}

              {activeTab === 'movements' && <MovementsView movements={movements} />}
            </>
          )}
        </main>
      </div>

      <ProductModal
        isOpen={isCreateModalOpen || selectedProduct !== null}
        isBusy={
          selectedProduct ? busyProductId === selectedProduct.id : modalBusy
        }
        errorMessage={modalError}
        currentUserName={currentUserName}
        initialProduct={selectedProduct}
        onClose={() => {
          setIsCreateModalOpen(false);
          setSelectedProductId(null);
          setAdminPassword(null);
          setModalError(null);
        }}
        onSubmit={async (input) => {
          if (selectedProduct) {
            const ok = await handleUpdateProduct(selectedProduct.id, {
              name: input.name,
              stock: input.stock,
              minStock: input.minStock,
              imageUrl: input.imageUrl,
            });
            if (ok) {
              setSelectedProductId(null);
              setAdminPassword(null);
            }
          } else {
            await handleCreateProduct(input);
          }
        }}
        onDelete={handleDeleteProduct}
      />

      <AdminPasswordModal
        isOpen={adminModalTarget !== null}
        authToken={authSession.token}
        productName={
          adminModalTarget?.kind === 'reset-catalog'
            ? 'Réinitialiser le catalogue'
            : adminModalTarget?.kind === 'delete-product'
              ? `Supprimer : ${adminModalTarget.product.name}`
              : adminModalTarget?.product.name
        }
        onClose={() => setAdminModalTarget(null)}
        onUnauthorized={() => handleSessionExpired()}
        onVerified={(password) => {
          const target = adminModalTarget;
          setAdminModalTarget(null);
          setModalError(null);
          if (!target) return;
          if (target.kind === 'reset-catalog') {
            void handleResetCatalog(password);
          } else if (target.kind === 'delete-product') {
            void handleDeleteProduct(target.product.id, password);
          } else if (target.kind === 'edit-product') {
            setIsCreateModalOpen(false);
            setAdminPassword(password);
            setSelectedProductId(target.product.id);
          } else {
            void handleUpdateProduct(
              target.product.id,
              { minStock: target.minStock },
              password
            );
          }
        }}
      />

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-5 right-5 z-50 max-w-sm bg-white border rounded-xl px-4 py-3 shadow-sm flex items-center gap-3 ${
            toast.kind === 'error'
              ? 'border-red-200 text-red-800'
              : toast.kind === 'warning'
                ? 'border-amber-200 text-amber-900'
                : 'border-zinc-200 text-zinc-900'
          }`}
        >
          {toast.kind === 'warning' || toast.kind === 'error' ? (
            <AlertTriangle
              className={`w-4 h-4 shrink-0 ${
                toast.kind === 'error' ? 'text-red-600' : 'text-amber-600'
              }`}
            />
          ) : (
            <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
          )}
          <span className="text-xs font-medium">{toast.message}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="Fermer la notification"
            className="text-zinc-400 hover:text-zinc-700 ml-1"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
