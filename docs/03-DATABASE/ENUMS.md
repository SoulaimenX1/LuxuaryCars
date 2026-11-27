# PostgreSQL Custom Enum Types (21)

All `21` custom enumerated types in schema `public`, extracted directly from `pg_enum` and `pg_type`.

| # | Enum Type | Allowed Values | Count |
| :---: | :--- | :--- | :---: |
| 1 | `account_status` | `invited`, `active`, `suspended` | 3 |
| 2 | `charge_type` | `late_return`, `fuel`, `mileage`, `damage`, `cleaning`, `other` | 6 |
| 3 | `condition_rating` | `excellent`, `good`, `fair`, `damaged` | 4 |
| 4 | `damage_severity` | `minor`, `moderate`, `major` | 3 |
| 5 | `deposit_status` | `pending`, `held`, `released`, `partially_retained`, `retained` | 5 |
| 6 | `document_status` | `draft`, `issued`, `signed`, `archived`, `void` | 5 |
| 7 | `document_type` | `contract`, `invoice`, `inspection_report`, `other`, `receipt`, `credit_note`, `deposit_receipt`, `handover_report`, `return_report`, `amendment` | 10 |
| 8 | `fuel_type` | `petrol`, `diesel`, `hybrid`, `plug_in_hybrid`, `electric` | 5 |
| 9 | `inspection_type` | `handover`, `return` | 2 |
| 10 | `invoice_status` | `draft`, `issued`, `paid`, `void` | 4 |
| 11 | `media_type` | `image`, `video` | 2 |
| 12 | `notification_type` | `new_vehicle`, `special_edition`, `limited_edition`, `general` | 4 |
| 13 | `payment_method` | `cash`, `card`, `bank_transfer`, `manual_agency_demo`, `manual_agency` | 5 |
| 14 | `payment_type` | `rental_payment`, `deposit_payment`, `deposit_refund`, `charge_payment`, `refund` | 5 |
| 15 | `rental_status` | `active`, `returned`, `closed` | 3 |
| 16 | `reservation_status` | `pending`, `confirmed`, `rejected`, `cancelled`, `expired`, `converted`, `no_show`, `awaiting_payment`, `cancelled_unpaid`, `active_rental`, `completed`, `overdue`, `returned` | 13 |
| 17 | `token_type` | `password_reset`, `email_verification` | 2 |
| 18 | `transmission_type` | `automatic`, `manual`, `semi_automatic` | 3 |
| 19 | `unavailability_reason` | `maintenance`, `repair`, `inspection`, `other` | 4 |
| 20 | `user_role` | `customer`, `staff`, `admin` | 3 |
| 21 | `vehicle_status` | `active`, `maintenance`, `retired`, `inactive` | 4 |
