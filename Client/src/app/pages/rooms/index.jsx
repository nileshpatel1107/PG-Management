import { useSearchParams } from "react-router";
import { roomStatus } from "./availability";
import UserFormModal from "../users/UserFormModal";
import { EmptyState } from "components/shared/EmptyState";
// Import Dependencies
import { useState, useCallback, useEffect, useMemo, useRef } from "react";
import { 
  PlusIcon, 
  MagnifyingGlassIcon, 
  Squares2X2Icon,
  TableCellsIcon 
} from "@heroicons/react/24/outline";

// Local Imports
import { Page } from "components/shared/Page";
import { 
  Button, 
  Card, 
  Input, 
  Select, 
  Spinner,
  Box,
  Skeleton
} from "components/ui";
import { roomApi, pgApi } from "server/api";
import { useAuthContext } from "app/contexts/auth/context";
import { ConfirmModal } from "components/shared/ConfirmModal";
import RoomFormModal from "./RoomFormModal";
import { RoomCard } from "./RoomCard";

// ----------------------------------------------------------------------

export default function RoomsPage() {
  const { user: currentUser } = useAuthContext();
  const [assignment, setAssignment] = useState(null);
  const [rooms, setRooms] = useState([]);
  const [pgs, setPGs] = useState([]);
  const [params, setParams] = useSearchParams();
  const propertyId = params.get("property");
  const selectedPGId = pgs.find((pg) => pg.id === propertyId)?.id ?? pgs[0]?.id;
  const latest = useRef(0);
  const [loading, setLoading] = useState(false);
  const [loadingPGs, setLoadingPGs] = useState(true);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingRoom, setEditingRoom] = useState(null);
  const [deleteRoom, setDeleteRoom] = useState(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [filterStatus, setFilterStatus] = useState("all");
  const [filterRoomType, setFilterRoomType] = useState("all");
  const [viewMode, setViewMode] = useState("grid"); // 'grid' or 'list'

  const fetchPGs = useCallback(async () => {
    try {
      setLoadingPGs(true);
      const response = await pgApi.getAll();
      const pgsData = response.data || response;
      setPGs(Array.isArray(pgsData) ? pgsData : []);
    } catch (error) {
      console.error("Failed to fetch PGs:", error);
      setPGs([]);
    } finally {
      setLoadingPGs(false);
    }
  }, []);

  const fetchRooms = useCallback(async () => {
    const request = ++latest.current;
    if (!selectedPGId) {
      setRooms([]);
      setLoading(false);
      return;
    }
    try {
      setLoading(true);
      const response = await roomApi.getByPgId(selectedPGId);
      if (request !== latest.current) return;
      const roomsData = response.data || response;
      setRooms(Array.isArray(roomsData) ? roomsData : []);
    } catch (error) {
      if (request !== latest.current) return;
      console.error("Failed to fetch rooms:", error);
      setRooms([]);
    } finally {
      if (request === latest.current) setLoading(false);
    }
  }, [selectedPGId]);

  useEffect(() => {
    fetchPGs();
  }, [fetchPGs]);

  useEffect(() => {
    setSearchQuery("");
    setFilterStatus("all");
    setFilterRoomType("all");
    setRooms([]);
    fetchRooms();
  }, [fetchRooms]);

  const handleCreate = () => {
    setEditingRoom(null);
    setIsFormOpen(true);
  };

  const handleEdit = (room) => {
    setEditingRoom(room);
    setIsFormOpen(true);
  };

  const handleDelete = async () => {
    if (!deleteRoom) return;

    try {
      await roomApi.delete(deleteRoom.id);
      await fetchRooms();
      setDeleteRoom(null);
    } catch (error) {
      console.error("Failed to delete room:", error);
      alert(error?.message || "Failed to delete room");
    }
  };

  const handleFormSubmit = async () => {
    await fetchRooms();
    setIsFormOpen(false);
    setEditingRoom(null);
  };

  // Filter and search rooms
  const filteredRooms = useMemo(() => {
    return rooms.filter((room) => {
      // Search filter
      const matchesSearch = 
        !searchQuery ||
        String(room.roomNumber).toLowerCase().includes(searchQuery.toLowerCase()) ||
        (room.description && room.description.toLowerCase().includes(searchQuery.toLowerCase())) ||
        (room.roomType && room.roomType.toLowerCase().includes(searchQuery.toLowerCase()));

      // Status filter
      const matchesStatus = filterStatus === "all" || roomStatus(room) === filterStatus;

      // Room type filter
      const matchesRoomType = 
        filterRoomType === "all" ||
        room.roomType === filterRoomType;

      return matchesSearch && matchesStatus && matchesRoomType;
    });
  }, [rooms, searchQuery, filterStatus, filterRoomType]);

  // Get unique room types for filter
  const roomTypes = useMemo(() => {
    const types = [...new Set(rooms.map(r => r.roomType).filter(Boolean))];
    return types;
  }, [rooms]);

  // Statistics
  const stats = useMemo(() => {
    const total = rooms.length;
    const available = rooms.filter(r => roomStatus(r) === "Available").length;
    const full = rooms.filter(r => roomStatus(r) === "Full").length;
    const totalCapacity = rooms.reduce((sum, r) => sum + r.capacity, 0);
    const totalOccupied = rooms.reduce((sum, r) => sum + r.occupiedBeds, 0);
    
    return { total, available, full, totalCapacity, totalOccupied };
  }, [rooms]);

  const canCreate = currentUser?.role === "SuperAdmin" || currentUser?.role === "PGAdmin";
  const canEdit = currentUser?.role === "SuperAdmin" || currentUser?.role === "PGAdmin";
  const canDelete = currentUser?.role === "SuperAdmin" || currentUser?.role === "PGAdmin";

  const pgOptions = pgs.map(pg => ({ value: pg.id, label: pg.name }));

  return (
    <Page title="Rooms and beds">
      <div className="transition-content w-full px-(--margin-x) pt-5 lg:pt-6">
        <div className="min-w-0 space-y-5">
          {/* Header */}
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-xl font-semibold text-gray-800 dark:text-dark-50">
                Rooms and beds
              </h2>
              <p className="mt-1 text-sm text-gray-600 dark:text-dark-300">
                {currentUser?.role === "PGAdmin" ? "Choose a free bed to add a student." : "Review occupancy and available beds by property."}
              </p>
            </div>
            {canCreate && (
              <Button className="gap-2" disabled={!selectedPGId} onClick={handleCreate} color="primary">
                <PlusIcon className="size-4" />
                <span>Add room</span>
              </Button>
            )}
          </div>

          {/* Statistics Cards */}
          {rooms.length > 0 && (
            <Box className="grid grid-cols-2 gap-3 lg:grid-cols-5 [&>*:first-child]:col-span-2 lg:[&>*:first-child]:col-span-1">
              <Card className="p-4">
                <Box className="text-sm text-gray-600 dark:text-dark-300">Total rooms</Box>
                <Box className="mt-1 text-2xl font-semibold text-gray-800 dark:text-dark-100">
                  {stats.total}
                </Box>
              </Card>
              <Card className="p-4">
                <Box className="text-sm text-gray-600 dark:text-dark-300">Available rooms</Box>
                <Box className="mt-1 text-2xl font-semibold text-success-600 dark:text-success-400">
                  {stats.available}
                </Box>
              </Card>
              <Card className="p-4">
                <Box className="text-sm text-gray-600 dark:text-dark-300">Full rooms</Box>
                <Box className="mt-1 text-2xl font-semibold text-error-600 dark:text-error-400">
                  {stats.full}
                </Box>
              </Card>
              <Card className="p-4">
                <Box className="text-sm text-gray-600 dark:text-dark-300">Total beds</Box>
                <Box className="mt-1 text-2xl font-semibold text-gray-800 dark:text-dark-100">
                  {stats.totalCapacity}
                </Box>
              </Card>
              <Card className="p-4">
                <Box className="text-sm text-gray-600 dark:text-dark-300">Occupied beds</Box>
                <Box className="mt-1 text-2xl font-semibold text-primary-600 dark:text-primary-400">
                  {stats.totalOccupied}
                </Box>
              </Card>
            </Box>
          )}

          {/* Filters and Search */}
          {pgs.length > 0 && (
            <Card className="p-4">
              <div className="space-y-4">
                {/* PG Selector */}
                <div className="w-full sm:max-w-xs">
                  <Select
                    label="Property"
                    data={pgOptions}
                    value={selectedPGId}
                    onChange={(e) => setParams({ property: e.target.value })}
                  />
                </div>

                {/* Search and Filters */}
                <div className="grid grid-cols-2 items-end gap-3 xl:flex">
                  {/* Search */}
                  <div className="col-span-2 min-w-0 flex-1">
                    <Input
                      label="Search rooms" placeholder="Number, type or description"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      prefix={<MagnifyingGlassIcon className="size-5" />}
                    />
                  </div>

                  {/* Status Filter */}
                  <div className="w-full xl:w-40">
                    <Select
                      label="Status"
                      data={[
                        { value: "all", label: "All statuses" },
                        ...["Available", "Full", "Check beds", "Unavailable"].map((value) => ({ value, label: value })),
                      ]}
                      value={filterStatus}
                      onChange={(e) => setFilterStatus(e.target.value)}
                    />
                  </div>

                  {/* Room type Filter */}
                  {roomTypes.length > 0 && (
                    <div className="w-full xl:w-40">
                      <Select
                        label="Room type"
                        data={[
                          { value: "all", label: "All types" },
                          ...roomTypes.map(type => ({ value: type, label: type })),
                        ]}
                        value={filterRoomType}
                        onChange={(e) => setFilterRoomType(e.target.value)}
                      />
                    </div>
                  )}

                  {/* View Mode Toggle */}
                  <div className="flex items-end gap-2">
                    <Button
                      aria-label="Room grid view" aria-pressed={viewMode === "grid"}
                      variant={viewMode === "grid" ? "filled" : "outlined"}
                      isIcon
                      onClick={() => setViewMode("grid")}
                      className="size-10"
                    >
                      <Squares2X2Icon className="size-5" />
                    </Button>
                    <Button
                      aria-label="Room list view" aria-pressed={viewMode === "list"}
                      variant={viewMode === "list" ? "filled" : "outlined"}
                      isIcon
                      onClick={() => setViewMode("list")}
                      className="size-10"
                    >
                      <TableCellsIcon className="size-5" />
                    </Button>
                  </div>
                </div>
              </div>
            </Card>
          )}

          {/* Rooms Grid/List */}
          {loadingPGs ? (
            <Box className="flex items-center justify-center py-12">
              <Spinner />
            </Box>
          ) : loading ? (
            <Box className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              {[1, 2, 3, 4].map((i) => (
                <Card key={i} className="overflow-hidden">
                  <Skeleton className="h-48 w-full" />
                  <Box className="p-4 space-y-3">
                    <Skeleton className="h-6 w-3/4" />
                    <Skeleton className="h-4 w-full" />
                    <Skeleton className="h-4 w-2/3" />
                    <Skeleton className="h-2 w-full" />
                  </Box>
                </Card>
              ))}
            </Box>
          ) : filteredRooms.length === 0 ? (
            <Card className="p-5">
              <EmptyState>
                {selectedPGId 
                  ? searchQuery || filterStatus !== "all" || filterRoomType !== "all"
                    ? "No rooms match your filters"
                    : !canCreate ? "No rooms found" : "No rooms found. Create your first room to get started."
                  : "Please select a PG to view rooms"
                }
              </EmptyState>
            </Card>
          ) : (
            <Box
              className={
                viewMode === "grid"
                  ? "grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3"
                  : "space-y-4"
              }
            >
              {filteredRooms.map((room) => (
                <RoomCard
                  key={room.id}
                  room={room}
                  onAssign={currentUser?.role === "PGAdmin" && currentUser.pgId === room.pgId ? setAssignment : undefined}
                  onEdit={handleEdit}
                  onDelete={setDeleteRoom}
                  canEdit={canEdit}
                  canDelete={canDelete}
                />
              ))}
            </Box>
          )}
        </div>
      </div>

      {/* Modals */}
      {assignment && (
        <UserFormModal
          isOpen
          assignment={assignment}
          onClose={() => setAssignment(null)}
          onSubmit={() => {
            setAssignment(null);
            fetchRooms();
          }}
        />
      )}

      {isFormOpen && (
        <RoomFormModal
          isOpen={isFormOpen}
          onClose={() => {
            setIsFormOpen(false);
            setEditingRoom(null);
          }}
          onSubmit={handleFormSubmit}
          room={editingRoom}
          pgId={selectedPGId}
        />
      )}

      {deleteRoom && (
        <ConfirmModal
          show={!!deleteRoom}
          onClose={() => setDeleteRoom(null)}
          onOk={handleDelete}
          state="pending"
          messages={{
            pending: {
              title: "Archive Room",
              description: `Archive room ${deleteRoom.roomNumber}? Its history will be kept.`,
              actionText: "Archive",
            },
          }}
        />
      )}
    </Page>
  );
}
