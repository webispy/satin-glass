import { Card, CardBody, Container, Grid, GridItem, Text } from '@satin-glass/react';

const places = ['Sunset Hill', 'Old Harbour', 'Pine Trail', 'River Walk', 'Night Market'];

export default function Example() {
  return (
    <Container>
      {/* as many columns as fit at 240 px or more each */}
      <Grid>
        {places.map((p) => <Card key={p}><CardBody><Text variant="headline" as="p">{p}</Text></CardBody></Card>)}
      </Grid>
      {/* a set number of columns by the Container's width: 1, then 2 from 480 px, then 4 from 720 px */}
      <Grid columns={{ base: 1, sm: 2, md: 4 }} style={{ marginTop: 16 }}>
        <GridItem as={Card} span={{ base: 'full', md: 2 }}><CardBody><Text variant="headline" as="p">Visits</Text></CardBody></GridItem>
        <Card><CardBody><Text variant="headline" as="p">Orders</Text></CardBody></Card>
        <Card><CardBody><Text variant="headline" as="p">Revenue</Text></CardBody></Card>
      </Grid>
    </Container>
  );
}
