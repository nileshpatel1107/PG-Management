FROM node:22-bookworm-slim AS ui
WORKDIR /client
COPY Client/package*.json ./
RUN npm ci --no-audit --no-fund
COPY Client/ ./
RUN npm run build

FROM mcr.microsoft.com/dotnet/sdk:8.0 AS server
WORKDIR /src
COPY Server/src/ ./
RUN dotnet publish PGMS.Api/PGMS.Api.csproj -c Release -o /out --no-self-contained

FROM mcr.microsoft.com/dotnet/aspnet:8.0
WORKDIR /app
COPY --from=server /out/ ./
COPY --from=ui /client/dist/ ./wwwroot/
ENV ASPNETCORE_ENVIRONMENT=Production
USER app
EXPOSE 8080
ENTRYPOINT ["dotnet", "PGMS.Api.dll"]
