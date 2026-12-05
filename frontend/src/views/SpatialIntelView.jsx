import React, { useEffect, useState, useMemo, useCallback } from 'react';
import { MapContainer, TileLayer, Circle, useMap, useMapEvents, Marker } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet.heat';
import axios from '../api/axios';
import { Target, Edit2, Trash2, MoreVertical, MapPin, Plus, Crosshair, Copy, Check } from 'lucide-react';
import Skeleton from '../components/Skeleton';
import { useToast } from '../context/ToastContext';
import { useTheme } from '../context/ThemeContext';
import { Button, Card, StatusBadge, Modal, ConfirmDialog, EmptyState } from '../components/ui';

const markerIcon = new L.DivIcon({
    html: `<div style="background-color: #4f46e5; width: 14px; height: 14px; border-radius: 50%; border: 2px solid white; box-shadow: 0 2px 8px rgba(79,70,229,0.6);"></div>`,
    className: 'custom-marker-icon',
    iconSize: [14, 14],
    iconAnchor: [7, 7],
});

const MapEventsHandler = ({ onClick, center, interactive = true }) => {
    const map = useMapEvents({
        click(e) {
            if (interactive && onClick) {
                onClick(e.latlng);
            }
        },
    });

    useEffect(() => {
        if (center) {
            map.setView(center, map.getZoom() < 13 ? 15 : map.getZoom());
        }
    }, [center, map]);

    return null;
};

const HeatmapLayer = ({ points }) => {
    const map = useMap();
    const [zoom, setZoom] = useState(map.getZoom());

    useEffect(() => {
        const handleZoom = () => setZoom(map.getZoom());
        map.on('zoomend', handleZoom);
        return () => map.off('zoomend', handleZoom);
    }, [map]);

    useEffect(() => {
        if (points && points.length > 0) {
            try {
                const heatData = points.map((p) => [p.lat, p.lng]);
                const bounds = L.latLngBounds(heatData);
                if (bounds.isValid()) {
                    map.fitBounds(bounds, { padding: [50, 50], maxZoom: 14 });
                }
            } catch (err) {
                console.warn('Heatmap bounds skipped:', err);
            }
        }
    }, [points, map]);

    useEffect(() => {
        if (!points || points.length === 0) return;

        const heatData = points.map((p) => [p.lat, p.lng, p.weight || 0.5]);
        const dynamicRadius = Math.max(20, 60 - zoom * 3);

        const layer = L.heatLayer(heatData, {
            radius: dynamicRadius,
            blur: 20,
            maxZoom: 17,
            minOpacity: 0.4,
            gradient: { 0.4: 'blue', 0.65: 'lime', 1: 'red' },
        }).addTo(map);

        return () => {
            map.removeLayer(layer);
        };
    }, [points, map, zoom]);

    return null;
};

const SpatialIntelView = () => {
    const { isDark } = useTheme();
    const [range, setRange] = useState('week');
    const [data, setData] = useState([]);
    const [loading, setLoading] = useState(true);
    const [offices, setOffices] = useState([]);
    const [showModal, setShowModal] = useState(false);
    const [editingOffice, setEditingOffice] = useState(null);
    const [confirmDeleteOffice, setConfirmDeleteOffice] = useState(null);
    const [activeMenu, setActiveMenu] = useState(null);
    const [locatingGps, setLocatingGps] = useState(false);
    const [copiedId, setCopiedId] = useState(null);
    const { showToast } = useToast();

    const [coordsInput, setCoordsInput] = useState('');
    const [radiusInput, setRadiusInput] = useState(100);

    // Interactive main-map geofence picker state
    const [mapPickerOpen, setMapPickerOpen] = useState(false);
    const [adjustingOffice, setAdjustingOffice] = useState(null);
    const [pickerCoords, setPickerCoords] = useState(null);
    const [pickerRadius, setPickerRadius] = useState(100);
    const [savingMapGeofence, setSavingMapGeofence] = useState(false);
    const [mapDraft, setMapDraft] = useState(null);

    useEffect(() => {
        if (showModal && editingOffice) {
            setCoordsInput(editingOffice.location || '');
            setRadiusInput(editingOffice.radius || 100);
        } else if (showModal) {
            setCoordsInput(mapDraft?.coords || '');
            setRadiusInput(mapDraft?.radius || 100);
        }
    }, [showModal, editingOffice, mapDraft]);

    const defaultCenter = useMemo(() => {
        if (offices.length > 0 && offices[0].location) {
            const parts = offices[0].location.split(',').map(Number);
            if (parts.length === 2 && !isNaN(parts[0]) && !isNaN(parts[1])) {
                return parts;
            }
        }
        return [18.5204, 73.8567];
    }, [offices]);

    const parsedCoords = useMemo(() => {
        if (!coordsInput) return null;
        const parts = coordsInput.split(',').map(Number);
        if (parts.length === 2 && !isNaN(parts[0]) && !isNaN(parts[1])) {
            return parts;
        }
        return null;
    }, [coordsInput]);

    const fetchData = useCallback(async () => {
        setLoading(true);
        try {
            const [res, officeRes] = await Promise.all([
                axios.get(`admin/spatial-density?range=${range}`),
                axios.get('admin/offices'),
            ]);
            setData(Array.isArray(res.data) ? res.data : []);
            setOffices(Array.isArray(officeRes.data) ? officeRes.data : []);
        } catch (err) {
            console.error('Map Data Error:', err);
            showToast(err.response?.data?.error || 'Failed to load location data.', 'error');
        } finally {
            setLoading(false);
        }
    }, [range, showToast]);

    useEffect(() => {
        fetchData();
    }, [fetchData]);

    const handleDelete = async (id) => {
        try {
            await axios.delete(`admin/offices/${id}`);
            showToast('Office location deleted.', 'success');
            setConfirmDeleteOffice(null);
            fetchData();
        } catch (e) {
            showToast(e.response?.data?.error || 'Unable to delete office.', 'error');
        }
    };

    const handleUseCurrentGps = () => {
        if (!navigator.geolocation) {
            showToast('Geolocation is not supported in this browser.', 'error');
            return;
        }
        setLocatingGps(true);
        navigator.geolocation.getCurrentPosition(
            (pos) => {
                const lat = pos.coords.latitude.toFixed(6);
                const lng = pos.coords.longitude.toFixed(6);
                setCoordsInput(`${lat}, ${lng}`);
                setLocatingGps(false);
                showToast('Pin placed at your current GPS location.', 'success');
            },
            () => {
                setLocatingGps(false);
                showToast('Unable to read GPS location. Check browser location permissions.', 'error');
            },
            { enableHighAccuracy: true, timeout: 10000 }
        );
    };

    const handleCopyCoords = async (office) => {
        try {
            await navigator.clipboard.writeText(office.location || '');
            setCopiedId(office.id);
            showToast('Coordinates copied to clipboard.', 'success');
            setTimeout(() => setCopiedId(null), 1500);
        } catch {
            showToast('Copy failed.', 'error');
        }
    };

    const startMapAdjustOffice = (office) => {
        const parts = (office.location || '').split(',').map(Number);
        const coords =
            parts.length === 2 && !isNaN(parts[0]) && !isNaN(parts[1]) ? parts : defaultCenter;
        setAdjustingOffice(office);
        setPickerCoords(coords);
        setPickerRadius(office.radius || 100);
        setMapPickerOpen(true);
        setActiveMenu(null);
    };

    const handleSaveMainMapGeofence = async () => {
        if (!pickerCoords) return;
        const coordStr = `${Number(pickerCoords[0]).toFixed(6)}, ${Number(pickerCoords[1]).toFixed(6)}`;
        if (adjustingOffice) {
            setSavingMapGeofence(true);
            try {
                await axios.put(`admin/offices/${adjustingOffice.id}`, {
                    location: coordStr,
                    radius: Number(pickerRadius) || 100,
                });
                showToast(`Updated ${adjustingOffice.name} geofence (${pickerRadius}m).`, 'success');
                setMapPickerOpen(false);
                setAdjustingOffice(null);
                setPickerCoords(null);
                fetchData();
            } catch (err) {
                showToast(err.response?.data?.error || 'Failed to update geofence.', 'error');
            } finally {
                setSavingMapGeofence(false);
            }
        } else {
            setMapDraft({ coords: coordStr, radius: Number(pickerRadius) || 100 });
            setEditingOffice(null);
            setMapPickerOpen(false);
            setShowModal(true);
        }
    };

    return (
        <div className="max-w-7xl mx-auto flex flex-col gap-6">
            {/* Header */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                    <h2 className="text-2xl sm:text-3xl font-extrabold font-display text-slate-900 dark:text-white tracking-tight">
                        Office Locations
                    </h2>
                    <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
                        Manage office GPS geofences, shift windows, and check-in activity heatmap
                    </p>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                    <div className="flex gap-1 p-1 bg-slate-200/70 dark:bg-slate-800/80 rounded-xl">
                        {['today', 'week', 'month'].map((r) => (
                            <button
                                key={r}
                                type="button"
                                onClick={() => setRange(r)}
                                className={`px-3.5 py-1.5 text-xs font-semibold capitalize rounded-lg transition-all cursor-pointer ${
                                    range === r
                                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                                }`}
                            >
                                {r}
                            </button>
                        ))}
                    </div>
                    <Button
                        variant={mapPickerOpen ? 'primary' : 'secondary'}
                        onClick={() => {
                            if (mapPickerOpen) {
                                setMapPickerOpen(false);
                                setAdjustingOffice(null);
                                setPickerCoords(null);
                            } else {
                                setAdjustingOffice(null);
                                setPickerCoords(defaultCenter);
                                setPickerRadius(100);
                                setMapPickerOpen(true);
                            }
                        }}
                    >
                        <Crosshair size={15} /> {mapPickerOpen ? 'Exit Map Picker' : 'Pick on Map'}
                    </Button>
                    <Button
                        onClick={() => {
                            setMapDraft(null);
                            setEditingOffice(null);
                            setShowModal(true);
                        }}
                    >
                        <Plus size={15} /> Add Office
                    </Button>
                </div>
            </div>

            {/* Map & Summary Side Card */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
                <Card padded={false} className="lg:col-span-9 h-[320px] sm:h-[420px] relative overflow-hidden">
                    {loading ? (
                        <div className="w-full h-full p-4 bg-white dark:bg-slate-900">
                            <Skeleton height="100%" className="h-full" />
                        </div>
                    ) : (
                        <MapContainer
                            center={defaultCenter}
                            zoom={offices.length > 0 ? 11 : 4}
                            className={`${isDark ? 'twishh-dark-map' : 'twishh-light-map'} ${
                                mapPickerOpen ? '!cursor-crosshair' : ''
                            }`}
                            style={{ height: '100%', width: '100%' }}
                        >
                            <TileLayer
                                url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
                                attribution="&copy; OpenStreetMap contributors"
                            />
                            <MapEventsHandler
                                interactive={mapPickerOpen}
                                onClick={(latlng) => {
                                    setPickerCoords([
                                        Number(latlng.lat.toFixed(6)),
                                        Number(latlng.lng.toFixed(6)),
                                    ]);
                                }}
                                center={mapPickerOpen ? pickerCoords : null}
                            />
                            <HeatmapLayer points={data} />

                            {offices.map((office) => {
                                if (!office.location || !office.location.includes(',')) return null;
                                if (adjustingOffice && adjustingOffice.id === office.id) return null;
                                const [lat, lng] = office.location.split(',').map(Number);
                                return (
                                    <Circle
                                        key={office.id}
                                        center={[lat, lng]}
                                        radius={office.radius || 100}
                                        pathOptions={{
                                            color: '#4f46e5',
                                            fillColor: '#4f46e5',
                                            fillOpacity: 0.14,
                                            weight: 2,
                                            dashArray: '5, 8',
                                        }}
                                    />
                                );
                            })}

                            {mapPickerOpen && pickerCoords && (
                                <>
                                    <Marker
                                        position={pickerCoords}
                                        icon={markerIcon}
                                        draggable
                                        eventHandlers={{
                                            dragend: (e) => {
                                                const pos = e.target.getLatLng();
                                                setPickerCoords([
                                                    Number(pos.lat.toFixed(6)),
                                                    Number(pos.lng.toFixed(6)),
                                                ]);
                                            },
                                        }}
                                    />
                                    <Circle
                                        center={pickerCoords}
                                        radius={pickerRadius}
                                        pathOptions={{
                                            color: '#10b981',
                                            fillColor: '#10b981',
                                            fillOpacity: 0.2,
                                            weight: 2,
                                            dashArray: '4, 6',
                                        }}
                                    />
                                </>
                            )}
                        </MapContainer>
                    )}

                    {/* Interactive Map Picker Controls Overlay */}
                    {mapPickerOpen && pickerCoords && (
                        <div className="absolute top-3 right-3 z-[950] w-[calc(100%-1.5rem)] sm:w-80 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border border-emerald-300 dark:border-emerald-500/40 rounded-2xl p-3.5 shadow-xl space-y-2.5">
                            <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                                    <Crosshair size={14} className="text-emerald-600 dark:text-emerald-400" />
                                    {adjustingOffice ? `Adjusting: ${adjustingOffice.name}` : 'Drop or Drag Geofence Pin'}
                                </span>
                                <span className="font-mono text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                                    {pickerRadius}m
                                </span>
                            </div>
                            <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
                                {pickerCoords[0]}, {pickerCoords[1]} (click map or drag pin)
                            </p>
                            <input
                                type="range"
                                min="25"
                                max="1000"
                                step="25"
                                value={pickerRadius}
                                onChange={(e) => setPickerRadius(Number(e.target.value))}
                                aria-label="Geofence radius in meters"
                                className="w-full accent-emerald-600 cursor-pointer"
                            />
                            <div className="flex items-center gap-2 pt-0.5">
                                <Button
                                    size="sm"
                                    className="flex-1"
                                    loading={savingMapGeofence}
                                    onClick={handleSaveMainMapGeofence}
                                >
                                    {adjustingOffice ? 'Save Geofence' : 'Create Office Here'}
                                </Button>
                                <Button
                                    size="sm"
                                    variant="secondary"
                                    onClick={() => {
                                        setMapPickerOpen(false);
                                        setAdjustingOffice(null);
                                        setPickerCoords(null);
                                    }}
                                >
                                    Cancel
                                </Button>
                            </div>
                        </div>
                    )}

                    {/* Map Legend Overlay */}
                    <div className="absolute bottom-2.5 left-2.5 sm:bottom-4 sm:left-4 z-[900] bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border border-slate-200 dark:border-white/10 rounded-xl p-2.5 sm:p-3.5 shadow-lg text-[11px] sm:text-xs space-y-1 sm:space-y-2">
                        <p className="font-bold text-slate-800 dark:text-white text-[10px] sm:text-[11px] uppercase tracking-wider">
                            Map Legend
                        </p>
                        <div className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
                            <span className="w-2.5 h-2.5 rounded-full bg-rose-500" />
                            <span>High Punch Density</span>
                        </div>
                        <div className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
                            <span className="w-2.5 h-2.5 rounded-full bg-blue-500" />
                            <span>Low Punch Density</span>
                        </div>
                        <div className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
                            <span className="w-3.5 h-3.5 rounded-full border-2 border-indigo-500 border-dashed" />
                            <span>Office Geofence</span>
                        </div>
                    </div>
                </Card>

                <Card className="lg:col-span-3 flex flex-col justify-between">
                    <div>
                        <h3 className="text-base font-bold font-display text-slate-900 dark:text-white flex items-center gap-2 mb-5">
                            <Target size={17} className="text-indigo-600 dark:text-indigo-400" />
                            Infrastructure
                        </h3>
                        <div className="space-y-4">
                            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-white/10">
                                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                                    Active Office Zones
                                </p>
                                <p className="mt-1 text-2xl font-bold font-display text-slate-900 dark:text-white tabular-nums">
                                    {loading ? <Skeleton width={48} height={26} /> : offices.length}
                                </p>
                            </div>
                            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-white/10">
                                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                                    Check-In Points ({range})
                                </p>
                                <p className="mt-1 text-2xl font-bold font-display text-emerald-600 dark:text-emerald-400 tabular-nums">
                                    {loading ? <Skeleton width={48} height={26} /> : data.length}
                                </p>
                            </div>
                        </div>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-4">
                        Employees must be within an active geofence circle to clock in without remote approval.
                    </p>
                </Card>
            </div>

            {/* Office List Table / Mobile Cards */}
            <Card padded={false} className="overflow-visible">
                {offices.length === 0 ? (
                    <EmptyState
                        icon={MapPin}
                        title="No office geofences configured"
                        description="Add an office boundary so employees can verify their location during check-in."
                        actionLabel="Add Office"
                        onAction={() => {
                            setEditingOffice(null);
                            setShowModal(true);
                        }}
                    />
                ) : (
                    <>
                        <div className="hidden md:block overflow-x-auto">
                            <table className="w-full text-left border-collapse">
                                <thead>
                                    <tr className="border-b border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-slate-800/40 text-xs font-semibold text-slate-500 dark:text-slate-400">
                                        <th className="py-3.5 px-5">Office Name</th>
                                        <th className="py-3.5 px-4">Coordinates</th>
                                        <th className="py-3.5 px-4">Radius</th>
                                        <th className="py-3.5 px-4">Shift Window</th>
                                        <th className="py-3.5 px-5 text-right">Actions</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 dark:divide-white/[0.06] text-sm">
                                    {offices.map((o) => (
                                        <tr
                                            key={o.id}
                                            className="hover:bg-slate-50/80 dark:hover:bg-white/[0.02] transition-colors"
                                        >
                                            <td className="py-3.5 px-5 font-semibold text-slate-900 dark:text-white">
                                                {o.name}
                                            </td>
                                            <td className="py-3.5 px-4">
                                                <div className="inline-flex items-center gap-2">
                                                    <span className="inline-flex items-center gap-1.5 font-mono text-xs text-indigo-600 dark:text-indigo-400">
                                                        <MapPin size={13} /> {o.location}
                                                    </span>
                                                    <button
                                                        type="button"
                                                        onClick={() => handleCopyCoords(o)}
                                                        title="Copy coordinates"
                                                        className="p-1 rounded-md text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 dark:hover:bg-white/10 transition-colors cursor-pointer"
                                                    >
                                                        {copiedId === o.id ? (
                                                            <Check size={13} className="text-emerald-500" />
                                                        ) : (
                                                            <Copy size={13} />
                                                        )}
                                                    </button>
                                                </div>
                                            </td>
                                            <td className="py-3.5 px-4">
                                                <StatusBadge tone="neutral">{o.radius}m</StatusBadge>
                                            </td>
                                            <td className="py-3.5 px-4">
                                                <div className="inline-flex items-center gap-2 font-mono text-xs">
                                                    <StatusBadge tone="brand">{o.startTime || '--:--'}</StatusBadge>
                                                    <span className="text-slate-400">to</span>
                                                    <StatusBadge tone="danger">{o.endTime || '--:--'}</StatusBadge>
                                                </div>
                                            </td>
                                            <td className="py-3.5 px-5 text-right relative">
                                                <button
                                                    type="button"
                                                    onClick={() => setActiveMenu(activeMenu === o.id ? null : o.id)}
                                                    className="p-2 rounded-lg text-slate-400 hover:text-slate-800 hover:bg-slate-100 dark:hover:text-white dark:hover:bg-white/10 cursor-pointer"
                                                >
                                                    <MoreVertical size={16} />
                                                </button>
                                                {activeMenu === o.id && (
                                                    <>
                                                        <div
                                                            className="fixed inset-0 z-40"
                                                            onClick={() => setActiveMenu(null)}
                                                        />
                                                        <div className="absolute right-5 top-11 w-44 bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 rounded-xl shadow-xl z-50 py-1.5 text-left">
                                                            <button
                                                                type="button"
                                                                onClick={() => startMapAdjustOffice(o)}
                                                                className="w-full px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/5 flex items-center gap-2 cursor-pointer"
                                                            >
                                                                <Crosshair size={14} className="text-emerald-500" /> Adjust on Map
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() => {
                                                                    setEditingOffice(o);
                                                                    setShowModal(true);
                                                                    setActiveMenu(null);
                                                                }}
                                                                className="w-full px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/5 flex items-center gap-2 cursor-pointer"
                                                            >
                                                                <Edit2 size={14} className="text-indigo-500" /> Edit Office
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() => {
                                                                    setConfirmDeleteOffice(o);
                                                                    setActiveMenu(null);
                                                                }}
                                                                className="w-full px-3.5 py-2 text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 flex items-center gap-2 cursor-pointer"
                                                            >
                                                                <Trash2 size={14} /> Delete Office
                                                            </button>
                                                        </div>
                                                    </>
                                                )}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>

                        {/* Mobile Card List */}
                        <div className="md:hidden divide-y divide-slate-100 dark:divide-white/[0.08]">
                            {offices.map((o) => (
                                <div key={o.id} className="p-4 space-y-2.5">
                                    <div className="flex items-start justify-between gap-2">
                                        <div>
                                            <p className="text-sm font-bold text-slate-900 dark:text-white">{o.name}</p>
                                            <div className="flex items-center gap-1.5 mt-0.5">
                                                <p className="text-xs font-mono text-indigo-600 dark:text-indigo-400">
                                                    {o.location}
                                                </p>
                                                <button
                                                    type="button"
                                                    onClick={() => handleCopyCoords(o)}
                                                    className="p-1 text-slate-400 hover:text-indigo-600"
                                                >
                                                    <Copy size={12} />
                                                </button>
                                            </div>
                                        </div>
                                        <StatusBadge tone="neutral">{o.radius}m</StatusBadge>
                                    </div>
                                    <div className="flex items-center justify-between gap-2 pt-1">
                                        <span className="text-xs font-mono text-slate-500">
                                            Shift: {o.startTime || '--:--'} – {o.endTime || '--:--'}
                                        </span>
                                        <div className="flex flex-wrap gap-2">
                                            <Button
                                                size="sm"
                                                variant="secondary"
                                                onClick={() => startMapAdjustOffice(o)}
                                            >
                                                Map Pin
                                            </Button>
                                            <Button
                                                size="sm"
                                                variant="secondary"
                                                onClick={() => {
                                                    setEditingOffice(o);
                                                    setShowModal(true);
                                                }}
                                            >
                                                Edit
                                            </Button>
                                            <Button
                                                size="sm"
                                                variant="danger-soft"
                                                onClick={() => setConfirmDeleteOffice(o)}
                                            >
                                                Delete
                                            </Button>
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </>
                )}
            </Card>

            {/* Add / Edit Office Modal */}
            <Modal
                open={showModal}
                onClose={() => {
                    setShowModal(false);
                    setEditingOffice(null);
                }}
                title={editingOffice ? 'Update Office Geofence' : 'Add Office Geofence'}
                subtitle="Use your current GPS location, enter coordinates, or click directly on the map"
                size="md"
            >
                <form
                    key={editingOffice?.id || 'new'}
                    onSubmit={async (e) => {
                        e.preventDefault();
                        try {
                            const formData = new FormData(e.target);
                            const payload = {
                                name: formData.get('n'),
                                address: formData.get('a'),
                                location: coordsInput,
                                radius: Number(radiusInput),
                                startTime: formData.get('st'),
                                endTime: formData.get('et'),
                            };
                            if (editingOffice) {
                                await axios.put(`admin/offices/${editingOffice.id}`, payload);
                                showToast('Office geofence updated.', 'success');
                            } else {
                                await axios.post('admin/offices', payload);
                                showToast('Office geofence added.', 'success');
                            }
                            setShowModal(false);
                            setEditingOffice(null);
                            fetchData();
                        } catch (err) {
                            showToast(err.response?.data?.error || 'Operation failed.', 'error');
                        }
                    }}
                    className="space-y-4"
                >
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5 block">
                                Office Name
                            </label>
                            <input
                                name="n"
                                defaultValue={editingOffice?.name || ''}
                                placeholder="e.g. Main HQ"
                                required
                                className="proto-input"
                            />
                        </div>
                        <div>
                            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5 block">
                                Street Address
                            </label>
                            <input
                                name="a"
                                defaultValue={editingOffice?.address || ''}
                                placeholder="City & street address"
                                required
                                className="proto-input"
                            />
                        </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                            <div className="flex items-center justify-between mb-1.5">
                                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                                    GPS Coordinates
                                </label>
                                <button
                                    type="button"
                                    onClick={handleUseCurrentGps}
                                    disabled={locatingGps}
                                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer disabled:opacity-50"
                                >
                                    <Crosshair size={12} className={locatingGps ? 'animate-spin' : ''} />
                                    {locatingGps ? 'Locating...' : 'Use Current GPS'}
                                </button>
                            </div>
                            <input
                                name="l"
                                value={coordsInput}
                                onChange={(e) => setCoordsInput(e.target.value)}
                                placeholder="18.5204, 73.8567"
                                required
                                className="proto-input font-mono text-xs"
                            />
                        </div>
                        <div>
                            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5 block">
                                Radius ({radiusInput}m)
                            </label>
                            <div className="flex items-center gap-3">
                                <input
                                    type="range"
                                    min="25"
                                    max="1000"
                                    step="25"
                                    value={radiusInput}
                                    onChange={(e) => setRadiusInput(Number(e.target.value))}
                                    className="flex-1 accent-indigo-600 cursor-pointer"
                                />
                                <input
                                    name="r"
                                    type="number"
                                    value={radiusInput}
                                    onChange={(e) => setRadiusInput(Number(e.target.value))}
                                    required
                                    className="proto-input w-24 font-mono text-xs"
                                />
                            </div>
                        </div>
                    </div>

                    <div className="h-52 rounded-xl overflow-hidden border border-slate-200 dark:border-white/10 relative z-0">
                        <MapContainer
                            center={parsedCoords || defaultCenter}
                            zoom={parsedCoords ? 15 : 12}
                            className={isDark ? 'twishh-dark-map' : 'twishh-light-map'}
                            style={{ height: '100%', width: '100%' }}
                        >
                            <TileLayer
                                url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
                                attribution="&copy; OpenStreetMap contributors"
                            />
                            <MapEventsHandler
                                onClick={(latlng) => {
                                    setCoordsInput(`${latlng.lat.toFixed(6)}, ${latlng.lng.toFixed(6)}`);
                                }}
                                center={parsedCoords}
                            />
                            {parsedCoords && (
                                <>
                                    <Marker
                                        position={parsedCoords}
                                        icon={markerIcon}
                                        draggable
                                        eventHandlers={{
                                            dragend: (e) => {
                                                const pos = e.target.getLatLng();
                                                setCoordsInput(`${pos.lat.toFixed(6)}, ${pos.lng.toFixed(6)}`);
                                            },
                                        }}
                                    />
                                    <Circle
                                        center={parsedCoords}
                                        radius={radiusInput || 100}
                                        pathOptions={{
                                            color: '#4f46e5',
                                            fillColor: '#4f46e5',
                                            fillOpacity: 0.16,
                                            weight: 1.5,
                                            dashArray: '4, 8',
                                        }}
                                    />
                                </>
                            )}
                        </MapContainer>
                        <div className="absolute bottom-2 right-2 bg-white/90 dark:bg-slate-900/90 backdrop-blur px-2.5 py-1 rounded-lg text-[11px] font-semibold text-slate-600 dark:text-slate-300 shadow pointer-events-none z-[1000]">
                            Click map or drag pin
                        </div>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                        <div>
                            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5 block">
                                Shift Start
                            </label>
                            <input
                                name="st"
                                type="time"
                                defaultValue={editingOffice?.startTime || '08:00'}
                                required
                                className="proto-input"
                            />
                        </div>
                        <div>
                            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5 block">
                                Shift End
                            </label>
                            <input
                                name="et"
                                type="time"
                                defaultValue={editingOffice?.endTime || '20:00'}
                                required
                                className="proto-input"
                            />
                        </div>
                    </div>

                    <Button type="submit" className="w-full" size="lg">
                        {editingOffice ? 'Save Geofence Changes' : 'Create Office Geofence'}
                    </Button>
                </form>
            </Modal>

            <ConfirmDialog
                open={Boolean(confirmDeleteOffice)}
                onClose={() => setConfirmDeleteOffice(null)}
                onConfirm={() => handleDelete(confirmDeleteOffice.id)}
                title="Delete Office Geofence?"
                message={`Permanently delete ${confirmDeleteOffice?.name}? Employees will no longer be able to verify location inside this zone.`}
                confirmLabel="Delete Office"
            />
        </div>
    );
};

export default SpatialIntelView;
