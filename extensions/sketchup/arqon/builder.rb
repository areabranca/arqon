# frozen_string_literal: true

module Areabranca
  module Arqon
    DICTIONARY = 'Areabranca.Arqon.v1'

    class Builder
      def initialize(model, revision, source = nil)
        @source = source
        @model = model
        @revision = revision
        @materials = {}
      end

      def import(data)
        raise 'Exit group or component edit mode first.' if @model.active_path
        raise 'No geometry to import.' unless data.fetch('floors').any? { |f| !f.fetch('items').empty? }

        @colors = data.fetch('colors')
        started = @model.start_operation('Import Arqon', true)
        raise 'Unable to start import.' unless started
        begin
          root = @model.entities.add_group
          stamp(root, data.fetch('building'), 'building')
          root.set_attribute('Areabranca.Arqon.Original', 'source', Base64.strict_encode64(@source)) if @source
          data['floors'].each do |floor|
            next if floor.fetch('items').empty?

            storey = root.entities.add_group
            stamp(storey, floor.fetch('name'), 'floor', 'elevation' => floor.fetch('elevation'))
            floor['items'].each { |item| build(storey.entities, item) }
            storey.transformation = Geom::Transformation.translation([0, 0, inches(floor['elevation'])])
          end
          raise 'SketchUp rejected the import.' unless @model.commit_operation
        rescue StandardError
          @model.abort_operation
          raise
        end
        root
      end

      private

      def stamp(entity, id, kind, meta = {})
        entity.name = id
        meta.merge('id' => id, 'kind' => kind, 'source_sha256' => @revision).each do |key, value|
          entity.set_attribute(DICTIONARY, key, value) unless value.nil?
        end
      end

      def inches(m)
        raise 'Invalid metric coordinate.' unless m.is_a?(Numeric) && m.finite?

        m.to_f / 0.0254
      end

      def material(id)
        @materials[id] ||= begin
          hex = @colors.fetch(id)
          raise "Bad colour for #{id}" unless /\A#[0-9a-f]{6}\z/i.match?(hex)

          # Never repaint a material already used by the host model.
          mat = @model.materials.add("Arqon · #{id}")
          mat.color = Sketchup::Color.new(*hex[1..].scan(/../).map(&:hex))
          mat.alpha = 0.35 if id == '@Glass'
          mat
        end
      end

      def build(entities, item)
        group = entities.add_group
        parts = item.fetch('parts')
        bounds = Geom::BoundingBox.new
        if item['outline']
          points = item['outline'].map { |x, y| Geom::Point3d.new(inches(x), inches(y), 0) }
          group.entities.add_edges(*(points + [points.first]))
        end
        component = %w[window door].include?(item.fetch('kind'))
        if component
          parts.each do |part|
            part.fetch('vertices').each { |v| bounds.add(Geom::Point3d.new(*v.map { |n| inches(n) })) }
          end
        end
        origin = component ? bounds.min : Geom::Point3d.new(0, 0, 0)
        parts.each do |part|
          unit = parts.length == 1 ? group : group.entities.add_group
          mesh_part(unit.entities, part, origin)
        end
        raise "Empty element #{item['key']}" if group.entities.length.zero?

        if component
          group.transformation = Geom::Transformation.translation(origin.to_a)
          group = group.to_component
          group.definition.name = "Arqon · #{item['key']}"
        end
        tag = "Arqon · #{item.fetch('tag')}"
        layer = @model.layers[tag]
        unless layer
          layer = @model.layers.add(tag)
          layer.visible = false if item['tag'] == 'Spaces'
        end
        group.layer = layer
        stamp(group, item.fetch('key'), item['kind'], item.fetch('meta'))
      end

      def mesh_part(entities, part, origin)
        vertices = part.fetch('vertices')
        faces = part.fetch('faces')
        mesh = Geom::PolygonMesh.new(vertices.length, faces.length)
        indices = vertices.map do |x, y, z|
          mesh.add_point(Geom::Point3d.new(inches(x) - origin.x, inches(y) - origin.y, inches(z) - origin.z))
        end
        faces.each do |triangle|
          ids = triangle.map { |n| indices.fetch(n) }
          raise 'Face below SketchUp precision.' unless ids.uniq.length == 3

          mesh.add_polygon(ids)
        end
        mat = material(part.fetch('material'))
        count = entities.add_faces_from_mesh(mesh, 0, mat, mat)
        raise 'SketchUp could not create every face. Check small features.' if count.zero? || count < faces.length

        entities.grep(Sketchup::Edge).each do |edge|
          a, b = edge.faces
          edge.hidden = true if edge.faces.length == 2 && a.normal.samedirection?(b.normal)
        end
      end
    end
  end
end
