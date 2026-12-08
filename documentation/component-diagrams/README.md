# Timar component diagrams

Editable `.drawio` files and `.png` exports. Dashed arrows mean "uses"; grey dashed components are planned (panels that still show sample data, and the AI service). Updated on 8 December 2026 for the latest code.

| Diagram | Shows |
| --- | --- |
| CMP-01 | The whole system: React app in the browser, Express API on Node.js (Vercel) with the Trip, Survey and Notification APIs, PostgreSQL (photos and receipts now in the images table), and the external systems (SMTP, Stripe, map tiles), with the planned AI service |
| CMP-02 | Components a public user and adopter use |
| CMP-03 | Components a volunteer uses |
| CMP-04 | Components a company uses |
| CMP-05 | Components Saltwater Marina staff (admin and field coordinator) use |

The per user diagrams follow the SDS reference, which gives one component diagram per actor. Generated from `../diagram-generator/components.cjs`.
