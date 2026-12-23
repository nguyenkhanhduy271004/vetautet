FROM maven:3.9-eclipse-temurin-17 AS build
WORKDIR /app
COPY . .
RUN mvn -q -B clean package -DskipTests -pl vetautet-start -am

FROM eclipse-temurin:17-jre-alpine AS runtime
WORKDIR /app
COPY --from=build /app/vetautet-start/target/vetautet-start-*.jar app.jar

EXPOSE 1122 6565

ENTRYPOINT ["java", "-jar", "app.jar"]
