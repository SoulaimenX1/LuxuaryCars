# Class Diagram — TypeORM Domain Entities (10 Entities)

Exact class attributes and entity associations extracted via TypeScript AST from all `*.entity.ts` files.

- **Rendered SVG Preview:** [`01_DOMAIN_ENTITIES_CLASS.svg`](01_DOMAIN_ENTITIES_CLASS.svg)
- **Editable Mermaid Source:** [`01_DOMAIN_ENTITIES_CLASS.mmd`](01_DOMAIN_ENTITIES_CLASS.mmd)

```mermaid
classDiagram
    class User {
        <<Entity: users>>
        +id: string
        +email: string
        +passwordHash: string null
        +role: UserRole
        +status: AccountStatus
        +firstName: string
        +lastName: string
        +phone: string null
        +emailVerifiedAt: Date null
        +lastLoginAt: Date null
        +createdAt: Date
        +updatedAt: Date
    }
    class CustomerProfile {
        <<Entity: customer_profiles>>
        +userId: string
        +dateOfBirth: string
        +addressLine: string null
        +city: string null
        +postalCode: string null
        +country: string null
        +licenseNumber: string
        +licenseCountry: string
        +licenseIssuedOn: string
        +licenseExpiresOn: string
    }
    class Brand {
        <<Entity: brands>>
        +id: string
        +name: string
        +logoUrl: string null
    }
    class Category {
        <<Entity: categories>>
        +id: string
        +name: string
        +description: string null
    }
    class VehicleModel {
        <<Entity: vehicle_models>>
        +id: string
        +brandId: string
        +categoryId: string
        +name: string
    }
    class Vehicle {
        <<Entity: vehicles>>
        +id: string
        +modelId: string
        +model: VehicleModel
        +manufactureYear: number
        +licensePlate: string
        +vin: string
        +color: string null
        +transmission: TransmissionType
        +fuelType: FuelType
        +seats: number
        +powerHp: number null
        +dailyPrice: string
        +securityDeposit: string
        +vehicleValue: string
        +mileageKm: number
        +description: string null
    }
    class VehicleImage {
        <<Entity: vehicle_images>>
        +id: string
        +vehicleId: string
        +storagePath: string
        +mediaType: MediaType
        +posterPath: string null
        +altText: string null
        +isPrimary: boolean
        +sortOrder: number
    }
    class Reservation {
        <<Entity: reservations>>
        +id: string
        +reservationNumber: string
        +customerId: string
        +vehicleId: string
        +pickupAt: Date
        +returnAt: Date
        +rentalDays: number
        +dailyPrice: string
        +depositAmount: string
        +totalAmount: string
        +extrasAmount: string
        +deliveryAmount: string
        +discountAmount: string
        +promotionCode: string null
        +status: ReservationStatus
        +customerNotes: string null
    }
    class Notification {
        <<Entity: notifications>>
        +id: string
        +type: NotificationType
        +title: string
        +message: string null
        +vehicleId: string null
        +isPublished: boolean
        +createdAt: Date
    }
    class PlatformSetting {
        <<Entity: platform_settings>>
        +key: string
        +value: string
        +category: string
        +description: string null
        +updatedBy: string null
        +updatedAt: Date
    }
    User "1" -- "0..1" CustomerProfile : has driver profile
    User "1" -- "0..*" Reservation : places
    Brand "1" -- "0..*" VehicleModel : manufactures
    Category "1" -- "0..*" VehicleModel : classifies
    VehicleModel "1" -- "0..*" Vehicle : instantiates fleet unit
    Vehicle "1" -- "0..*" VehicleImage : displays media
    Vehicle "1" -- "0..*" Reservation : booked in
    Vehicle "0..1" -- "0..*" Notification : announces
```

## Source Files

- `User` — [backend/src/users/entities/user.entity.ts](../../../backend/src/users/entities/user.entity.ts)
- `CustomerProfile` — [backend/src/customer-profiles/entities/customer-profile.entity.ts](../../../backend/src/customer-profiles/entities/customer-profile.entity.ts)
- `Brand` — [backend/src/vehicles/entities/brand.entity.ts](../../../backend/src/vehicles/entities/brand.entity.ts)
- `Category` — [backend/src/vehicles/entities/category.entity.ts](../../../backend/src/vehicles/entities/category.entity.ts)
- `VehicleModel` — [backend/src/vehicles/entities/vehicle-model.entity.ts](../../../backend/src/vehicles/entities/vehicle-model.entity.ts)
- `Vehicle` — [backend/src/vehicles/entities/vehicle.entity.ts](../../../backend/src/vehicles/entities/vehicle.entity.ts)
- `VehicleImage` — [backend/src/vehicles/entities/vehicle-image.entity.ts](../../../backend/src/vehicles/entities/vehicle-image.entity.ts)
- `Reservation` — [backend/src/reservations/entities/reservation.entity.ts](../../../backend/src/reservations/entities/reservation.entity.ts)
- `Notification` — [backend/src/notifications/entities/notification.entity.ts](../../../backend/src/notifications/entities/notification.entity.ts)
- `PlatformSetting` — [backend/src/settings/entities/platform-setting.entity.ts](../../../backend/src/settings/entities/platform-setting.entity.ts)
