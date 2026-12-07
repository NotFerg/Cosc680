# Customer signup and profile linking

Open **Log in → Create an account** to register with a display name, email and password. The frontend calls Supabase Auth. When Auth inserts a user, the database trigger inserts a profile in the same transaction. A profile insertion error rolls back the new Auth user.

| Column                  | Source                                                                                          |
| ----------------------- | ----------------------------------------------------------------------------------------------- |
| `profiles.id`           | PostgreSQL generates the application profile UUID. Pickup orders reference this ID.             |
| `profiles.auth_user_id` | The new `auth.users.id`. The unique foreign key allows one linked profile per user.             |
| `profiles.role`         | The trigger assigns `customer` regardless of submitted metadata.                                |
| `profiles.display_name` | The trimmed signup name, with `Customer` as the fallback for Auth users created without a name. |

## Verify one signup

Register a staging customer and copy their user ID from **Authentication → Users**. Substitute it below. Expect one row with a matching Auth ID, a separate profile ID, the submitted display name and the customer role.

```sql
select u.id as auth_id, p.auth_user_id, p.id as profile_id, p.display_name, p.role
from auth.users u
left join public.profiles p on p.auth_user_id = u.id
where u.id = '<signup-user-uuid>'::uuid;
```
