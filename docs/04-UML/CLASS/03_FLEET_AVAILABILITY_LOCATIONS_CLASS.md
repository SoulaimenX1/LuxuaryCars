# Class Diagram — Fleet Catalog, Availability & Locations

Real AST class structure for fleet CRUD, real-time calendar/conflict checking, agency assignments, and vehicle movements.

- **Rendered SVG Preview:** [`03_FLEET_AVAILABILITY_LOCATIONS_CLASS.svg`](03_FLEET_AVAILABILITY_LOCATIONS_CLASS.svg)
- **Editable Mermaid Source:** [`03_FLEET_AVAILABILITY_LOCATIONS_CLASS.mmd`](03_FLEET_AVAILABILITY_LOCATIONS_CLASS.mmd)

```mermaid
classDiagram
    class VehiclesController {
        <<Controller>>
        +getBrands(inFleet)
        +getCategories()
        +getModels()
        +createBrand(dto)
        +createCategory(dto)
        +createModel(dto)
        +deleteBrand(id, force)
        +uploadBrandLogo(id, file)
        +deleteBrandLogo(id)
        +deleteCategory(id, force)
        +deleteModel(id, force)
        +getPublicCatalog()
        +publicMedia(vehicleId)
        +galleryPhotoUpload(plate, file)
        +getAvailableVehicles(dto)
        +getVehicles()
        +createVehicle(dto)
        +updateVehicle(licensePlate, dto)
    }
    class VehiclesService {
        <<Service>>
        +maintenanceState: MaintenanceSchemaState
        +findAllBrands(options)
        +findAllCategories()
        +findAllModels()
        +createBrand(dto)
        +uploadBrandLogo(brandId, file)
        +deleteBrandLogo(brandId)
        +createCategory(dto)
        +createModel(dto)
        +deleteBrand(id, force)
        +deleteCategory(id, force)
        +deleteModel(id, force)
        +deleteVehicle(licensePlate)
        +findAllVehicles()
        +createVehicle(dto)
        +updateVehicle(licensePlate, dto)
        +getPublicMedia(vehicleId)
        +addGalleryPhoto(licensePlate, file)
        +saveVehicleImage(licensePlate, file)
    }
    class AvailabilityController {
        <<Controller>>
        +calendar(vehicleId, query)
    }
    class AvailabilityCheckController {
        <<Controller>>
        +check(body)
        +alternatives(body)
    }
    class AvailabilityService {
        <<Service>>
        -requireVehicle(vehicleId)
        -loadBlocks(vehicleId, from, to, excludeReservationId)
        -bufferMs(location)
        +calendar(vehicleId, month)
        +check(input)
        +getAlternatives(input)
        -findNextAvailableInterval(vehicleId, location, timezone, buffer)
        -findSimilarAvailableVehicles(excludeVehicleId, pickupAt, returnAt)
    }
    class LocationsController {
        <<Controller>>
        +agencyForVehicle(vehicleId)
    }
    class LocationsAdminController {
        <<Controller>>
        +vehicles()
        +assigned(locationId)
        +assign(locationId, body)
    }
    class LocationsService {
        <<Service>>
        +onModuleInit()
        +assignedAgencyForVehicle(vehicleId)
        -configuredDefaultAgency()
        +getLocation(locationId)
        +allLocationsForAdmin()
        +listVehiclesForAssignment()
        +assignedVehicleIds(locationId)
        +setAssignedVehicles(locationId, vehicleIds)
    }
    class VehicleMovementsAdminController {
        <<Controller>>
        +current(vehicleId)
        +list(vehicleId, limit)
        +create(req, dto)
        +setHome(id, dto)
    }
    class VehicleMovementsService {
        <<Service>>
        +current(vehicleId, executor)
        +list(vehicleId, limit, executor)
        +createManualEvent(dto, actorId)
        +setHome(vehicleId, homeLocationId)
    }
    VehiclesController --> VehiclesService : delegates
    AvailabilityController --> AvailabilityService : calendar
    AvailabilityCheckController --> AvailabilityService : check & alternatives
    LocationsController --> LocationsService : public agency
    LocationsAdminController --> LocationsService : admin bindings
    VehicleMovementsAdminController --> VehicleMovementsService : logs transfers
```

## Source Files

- `VehiclesController` — [backend/src/vehicles/vehicles.controller.ts](../../../backend/src/vehicles/vehicles.controller.ts)
- `VehiclesService` — [backend/src/vehicles/vehicles.service.ts](../../../backend/src/vehicles/vehicles.service.ts)
- `AvailabilityController` — [backend/src/availability/availability.controller.ts](../../../backend/src/availability/availability.controller.ts)
- `AvailabilityCheckController` — [backend/src/availability/availability.controller.ts](../../../backend/src/availability/availability.controller.ts)
- `AvailabilityService` — [backend/src/availability/availability.service.ts](../../../backend/src/availability/availability.service.ts)
- `LocationsController` — [backend/src/locations/locations.controller.ts](../../../backend/src/locations/locations.controller.ts)
- `LocationsAdminController` — [backend/src/locations/locations.controller.ts](../../../backend/src/locations/locations.controller.ts)
- `LocationsService` — [backend/src/locations/locations.service.ts](../../../backend/src/locations/locations.service.ts)
- `VehicleMovementsAdminController` — [backend/src/vehicle-movements/vehicle-movements.controller.ts](../../../backend/src/vehicle-movements/vehicle-movements.controller.ts)
- `VehicleMovementsService` — [backend/src/vehicle-movements/vehicle-movements.service.ts](../../../backend/src/vehicle-movements/vehicle-movements.service.ts)
