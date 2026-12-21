FROM node:24-alpine AS ui
WORKDIR /app
COPY package.json .
RUN npm install --no-audit --no-fund
COPY web web
RUN npm run build
FROM golang:1.26-alpine AS server
WORKDIR /app
COPY go.mod .
RUN go mod download github.com/lib/pq github.com/gosnmp/gosnmp
COPY *.go ./
COPY --from=ui /app/dist dist
RUN go test ./... && CGO_ENABLED=0 go build -o /nms .
FROM alpine:3.23
RUN apk add --no-cache iputils-ping
COPY --from=server /nms /usr/local/bin/nms
USER 65532:65532
EXPOSE 8080
CMD ["nms"]
