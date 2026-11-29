# Run SHOPY locally in WSL

From WSL, start the complete local stack with:

```bash
bash "/mnt/d/VS Code/CN PROJECT/run-wsl.sh"
```

The script uses the existing PostgreSQL service on `127.0.0.1:5432`. On first
setup, it creates the `shopy_user` role and `shopy_db` database and may prompt
for the WSL user's sudo password. Later runs verify the saved database
credentials without requiring sudo. It installs Linux Node dependencies when
needed, initializes the schema without dropping existing tables, seeds the
application, then starts the API and frontend.

Open `http://localhost:3000`. The API health check is at
`http://localhost:8000/api/v1/health`. On first setup, the generated admin
password is stored in `~/.config/shopy/admin-password`; the admin email is
`hammadnawaz276@gmail.com`. Existing admin passwords are not changed when the
script is run again.

Stop both development servers with `Ctrl+C`. The PostgreSQL database and its
data remain in place between runs.

The script checks ports 3000 and 8000 before starting. If both compatible
SHOPY services are already responding, it reuses them and exits. If an old,
unhealthy, or unrelated service occupies either port, stop that service first
and run the script again; the script will not kill an unknown process.
